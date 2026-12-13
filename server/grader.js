const { validateUserSql, runUserSql, runSequenceInSandbox } = require('./db/mssqlRunner');

// In-memory cache of reference SELECT results keyed by dbId::questionId::datasetIdx
const refSelectCache = new Map();

function clearGraderCache() {
  refSelectCache.clear();
}

function normalizeCell(v) {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'number') {
    // Round tiny floating noise (e.g. DECIMAL/FLOAT comparisons)
    return `N:${Math.round(v * 10000) / 10000}`;
  }
  const s = String(v).trim();
  // Normalize numeric strings if they parse cleanly as finite numbers and don't have leading zeros like '0071'
  if (/^-?\d+(\.\d+)?$/.test(s) && !/^0\d+/.test(s)) {
    const num = Number(s);
    if (Number.isFinite(num)) {
      return `N:${Math.round(num * 10000) / 10000}`;
    }
  }
  return `S:${s}`;
}

function normalizeResultSet(rs, orderMatters = false) {
  if (!rs) return null;
  const colCount = (rs.columns || []).length;
  const rows = (rs.rows || []).map((r) => JSON.stringify(r.map(normalizeCell)));
  if (!orderMatters) {
    rows.sort();
  }
  return { colCount, rows };
}

function resultSetsEqual(a, b, orderMatters = false) {
  if (!a || !b) return false;
  const na = normalizeResultSet(a, orderMatters);
  const nb = normalizeResultSet(b, orderMatters);
  if (na.colCount !== nb.colCount) return false;
  if (na.rows.length !== nb.rows.length) return false;
  for (let i = 0; i < na.rows.length; i++) {
    if (na.rows[i] !== nb.rows[i]) return false;
  }
  return true;
}

function violatesDivision(sql) {
  // Ignore quoted SQL text, delimited identifiers and nested T-SQL comments.
  let code = '', depth = 0;
  for (let i = 0; i < sql.length; i++) {
    const pair = sql.slice(i, i + 2);
    if (pair === '/*') { depth++; i++; code += ' '; continue; }
    if (depth) {
      if (pair === '*/') { depth--; i++; }
      continue;
    }
    if (pair === '--') {
      while (i < sql.length && !/[\r\n]/.test(sql[i])) i++;
      code += ' ';
    } else if ("'\"[".includes(sql[i])) {
      const end = sql[i] === '[' ? ']' : sql[i];
      while (++i < sql.length) {
        if (sql[i] !== end) continue;
        if (sql[i + 1] !== end) break;
        i++;
      }
      code += ' ? ';
    } else code += sql[i];
  }
  return /\b(?:GROUP\s+BY|HAVING)\b/i.test(code);
}

function describeMismatch(actual, expected) {
  if (actual.columns.length !== expected.columns.length) {
    return ['Số cột cần trả về: ' + expected.columns.length + '. Bài làm trả về ' + actual.columns.length + ' cột. Kiểm tra danh sách SELECT.'];
  }
  const counts = new Map();
  const key = row => JSON.stringify(row.map(normalizeCell));
  for (const row of expected.rows) counts.set(key(row), (counts.get(key(row)) || 0) + 1);
  const extra = [], missing = [], seen = new Set();
  let repeated = 0;
  for (const row of actual.rows) {
    const id = key(row);
    if (counts.get(id)) counts.set(id, counts.get(id) - 1);
    else {
      extra.push(row);
      if (seen.has(id)) repeated++;
    }
    seen.add(id);
  }
  for (const row of expected.rows) {
    const id = key(row);
    if (counts.get(id)) {
      missing.push(row);
      counts.set(id, counts.get(id) - 1);
    }
  }
  if (!extra.length && !missing.length) return ['Đủ dòng nhưng sai thứ tự. Kiểm tra ORDER BY và cách xử lý các giá trị bằng nhau.'];
  const hints = [];
  for (const [name, rows] of [['Thiếu', missing], ['Thừa', extra]]) {
    if (rows.length) hints.push(name + ' ' + rows.length + ' dòng. Ví dụ: ' + JSON.stringify(rows[0]).slice(0, 220));
  }
  if (repeated) hints.push(repeated + ' dòng thừa bị lặp. Kiểm tra quan hệ một–nhiều và điều kiện JOIN.');
  if ([...missing, ...extra].some(row => row.includes(null))) hints.push('Có giá trị NULL trong phần chênh lệch. Kiểm tra IS NULL và điều kiện lọc.');
  return hints;
}

async function gradeSelect(db, question, userSql, debugInfo) {
  const datasets = [''];
  if (db.hiddenSql && db.hiddenSql.trim()) datasets.push(db.hiddenSql);
  if (question.hiddenSeedSql && question.hiddenSeedSql.trim()) datasets.push(question.hiddenSeedSql);

  for (let idx = 0; idx < datasets.length; idx++) {
    const extraSeed = datasets[idx];
    const userRes = await runUserSql(db.schemaSql, userSql, extraSeed);
    if (!userRes.ok || !userRes.resultSets || userRes.resultSets.length === 0) {
      debugInfo.reason = `User SELECT failed on dataset ${idx}: ${userRes.error || 'No result set'}`;
      return false;
    }

    const cacheKey = `${db.id}::${question.id}::${idx}`;
    let refRs = refSelectCache.get(cacheKey);
    if (!refRs) {
      const refRes = await runUserSql(db.schemaSql, question.referenceSql, extraSeed);
      if (!refRes.ok || !refRes.resultSets || refRes.resultSets.length === 0) {
        debugInfo.reason = `Reference SELECT failed on dataset ${idx}: ${refRes.error || 'No result set'}`;
        return false;
      }
      refRs = refRes.resultSets[refRes.resultSets.length - 1];
      refSelectCache.set(cacheKey, refRs);
    }

    const userRs = userRes.resultSets[userRes.resultSets.length - 1];
    if (!resultSetsEqual(userRs, refRs, Boolean(question.orderMatters))) {
      debugInfo.reason = `Mismatch on dataset ${idx}`;
      debugInfo.hints = idx === 0 ? describeMismatch(userRs, refRs)
        : ['Đúng trên dữ liệu mẫu. Hãy thử với dữ liệu trùng, NULL hoặc tập rỗng.'];
      return false;
    }
  }
  return true;
}

async function gradeDml(db, question, userSql, debugInfo) {
  const tables = question.verifyTables || [];
  if (tables.length === 0) {
    debugInfo.reason = 'No verifyTables configured';
    return false;
  }

  const datasets = [''];
  if (question.hiddenSeedSql && question.hiddenSeedSql.trim()) datasets.push(question.hiddenSeedSql);

  const inspectSteps = tables.map((t) => `SELECT * FROM [${t}];`);

  for (let idx = 0; idx < datasets.length; idx++) {
    const extraSeed = datasets[idx];
    const userSeq = await runSequenceInSandbox(db.schemaSql, [userSql, ...inspectSteps], extraSeed);
    if (!userSeq.ok || !userSeq.results[0]?.ok) {
      debugInfo.reason = `User DML failed on dataset ${idx}: ${userSeq.results[0]?.error || userSeq.error}`;
      return false;
    }

    const refSeq = await runSequenceInSandbox(db.schemaSql, [question.referenceSql, ...inspectSteps], extraSeed);
    if (!refSeq.ok || !refSeq.results[0]?.ok) {
      debugInfo.reason = `Reference DML failed on dataset ${idx}: ${refSeq.results[0]?.error || refSeq.error}`;
      return false;
    }

    for (let tIdx = 0; tIdx < tables.length; tIdx++) {
      const uRs = userSeq.results[tIdx + 1]?.resultSets?.[0];
      const rRs = refSeq.results[tIdx + 1]?.resultSets?.[0];
      if (!resultSetsEqual(uRs, rRs, false)) {
        debugInfo.reason = `Table ${tables[tIdx]} mismatch on dataset ${idx}`;
        return false;
      }
    }
  }
  return true;
}

async function gradeDdl(db, question, userSql, debugInfo) {
  const { table, column, dataType } = question.verify || {};
  if (!table || !column) {
    debugInfo.reason = 'Invalid DDL verify spec';
    return false;
  }

  const checkSql = `
SELECT TABLE_NAME, COLUMN_NAME, DATA_TYPE
FROM INFORMATION_SCHEMA.COLUMNS
WHERE UPPER(TABLE_NAME) = UPPER(N'${table}')
  AND UPPER(COLUMN_NAME) = UPPER(N'${column}');
`;
  const seq = await runSequenceInSandbox(db.schemaSql, [userSql, checkSql]);
  if (!seq.ok || !seq.results[0]?.ok) {
    debugInfo.reason = `DDL failed: ${seq.results[0]?.error || seq.error}`;
    return false;
  }

  const rows = seq.results[1]?.resultSets?.[0]?.rows || [];
  if (rows.length !== 1) {
    debugInfo.reason = `Column ${table}.${column} not found`;
    return false;
  }
  if (dataType) {
    const actualType = String(rows[0][2] || '').toLowerCase();
    if (actualType !== dataType.toLowerCase()) {
      debugInfo.reason = `Expected type ${dataType}, got ${actualType}`;
      return false;
    }
  }
  return true;
}

async function gradeTrigger(db, question, userSql, debugInfo) {
  const tests = question.triggerTests || [];
  if (tests.length === 0) {
    debugInfo.reason = 'No triggerTests configured';
    return false;
  }

  // First ensure userSql actually creates a trigger
  const triggerCheckSql = `SELECT COUNT(*) AS Cnt FROM sys.triggers WHERE is_ms_shipped = 0 AND parent_class = 1;`;
  const initSeq = await runSequenceInSandbox(db.schemaSql, [userSql, triggerCheckSql]);
  if (!initSeq.ok || !initSeq.results[0]?.ok) {
    debugInfo.reason = `CREATE TRIGGER failed: ${initSeq.results[0]?.error || initSeq.error}`;
    return false;
  }
  const trgCount = Number(initSeq.results[1]?.resultSets?.[0]?.rows?.[0]?.[0] || 0);
  if (trgCount < 1) {
    debugInfo.reason = 'No trigger was created by user SQL';
    return false;
  }

  for (const test of tests) {
    const userSeq = await runSequenceInSandbox(db.schemaSql, [userSql, test.sql, test.verifySql]);
    const refSeq = await runSequenceInSandbox(db.schemaSql, [question.referenceSql, test.sql, test.verifySql]);

    if (!userSeq.ok || !userSeq.results[0]?.ok) {
      debugInfo.reason = `Trigger setup failed on test ${test.name}`;
      return false;
    }
    if (!refSeq.ok || !refSeq.results[0]?.ok) {
      debugInfo.reason = `Reference trigger setup failed on test ${test.name}`;
      return false;
    }

    // If test expects success (no rollback), user's test.sql must succeed
    if (!test.expectRollback && !userSeq.results[1]?.ok) {
      debugInfo.reason = `Valid test ${test.name} failed unexpectedly: ${userSeq.results[1]?.error}`;
      return false;
    }

    const uVerify = userSeq.results[2]?.resultSets?.[0];
    const rVerify = refSeq.results[2]?.resultSets?.[0];
    if (!resultSetsEqual(uVerify, rVerify, false)) {
      debugInfo.reason = `Post-trigger state mismatch on test ${test.name}`;
      return false;
    }
  }

  return true;
}

async function gradeSubmission(db, question, userSql) {
  if (question.skills?.includes('DIVISION') && violatesDivision(userSql)) {
    const message = 'Phép chia không cho phép GROUP BY hoặc HAVING. Thử tìm phần tử còn thiếu bằng NOT EXISTS hoặc EXCEPT.';
    return { correct: false, debugReason: message, hints: [message] };
  }
  const debugInfo = { reason: null };
  const check = validateUserSql(userSql);
  if (!check.valid) {
    return { correct: false, debugReason: check.reason };
  }

  let correct = false;
  if (question.type === 'select') {
    correct = await gradeSelect(db, question, userSql, debugInfo);
  } else if (question.type === 'dml') {
    correct = await gradeDml(db, question, userSql, debugInfo);
  } else if (question.type === 'ddl') {
    correct = await gradeDdl(db, question, userSql, debugInfo);
  } else if (question.type === 'trigger') {
    correct = await gradeTrigger(db, question, userSql, debugInfo);
  }

  return { correct, debugReason: debugInfo.reason, hints: debugInfo.hints };
}

module.exports = { gradeSubmission, clearGraderCache };
