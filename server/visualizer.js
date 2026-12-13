const { validateUserSql, runSequenceInSandbox } = require('./db/mssqlRunner');

const MAX_PREVIEW_ROWS = 50;

function stripComments(sql) {
  return (sql || '')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/--.*$/gm, ' ')
    .trim()
    .replace(/;+\s*$/, '');
}

// Find matching closing paren starting at openIdx, respecting single-quoted strings
function findMatchingParen(sql, openIdx) {
  let depth = 0;
  let inStr = false;
  for (let i = openIdx; i < sql.length; i++) {
    const ch = sql[i];
    if (inStr) {
      if (ch === "'") {
        if (sql[i + 1] === "'") {
          i++;
        } else {
          inStr = false;
        }
      }
      continue;
    }
    if (ch === "'") {
      inStr = true;
    } else if (ch === '(') {
      depth++;
    } else if (ch === ')') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

// Extract WITH cte1 AS (...), cte2 AS (...) prefix if present
function extractCtes(sql) {
  const trimmed = sql.trim();
  if (!/^WITH\b/i.test(trimmed)) {
    return { ctePrefix: '', ctes: [], mainSql: trimmed };
  }

  let pos = 4; // after WITH
  const ctes = [];

  while (pos < trimmed.length) {
    while (pos < trimmed.length && /\s/.test(trimmed[pos])) pos++;
    const nameMatch = trimmed.slice(pos).match(/^(\[?\w+\]?)\s*(?:\([^)]*\))?\s*AS\s*\(/i);
    if (!nameMatch) break;

    const cteName = nameMatch[1].replace(/^\[|\]$/g, '');
    const openIdx = pos + nameMatch[0].length - 1;
    const closeIdx = findMatchingParen(trimmed, openIdx);
    if (closeIdx < 0) break;

    const bodySql = trimmed.slice(openIdx + 1, closeIdx).trim();
    ctes.push({ name: cteName, bodySql });

    pos = closeIdx + 1;
    while (pos < trimmed.length && /\s/.test(trimmed[pos])) pos++;
    if (trimmed[pos] === ',') {
      pos++;
      continue;
    }
    break;
  }

  if (ctes.length === 0) {
    return { ctePrefix: '', ctes: [], mainSql: trimmed };
  }

  const ctePrefix = trimmed.slice(0, pos).trim();
  const mainSql = trimmed.slice(pos).trim();
  return { ctePrefix, ctes, mainSql };
}

// Find top-level (depth 0, outside quotes) keyword positions
function findTopLevelKeywords(sql, predicates = false) {
  const keywords = [];
  let depth = 0;
  let inStr = false;
  let i = 0;

  while (i < sql.length) {
    const ch = sql[i];
    if (inStr) {
      if (ch === "'") {
        if (sql[i + 1] === "'") i++;
        else inStr = false;
      }
      i++;
      continue;
    }
    if (ch === "'") {
      inStr = true;
      i++;
      continue;
    }
    if (ch === '(') {
      depth++;
      i++;
      continue;
    }
    if (ch === ')') {
      depth = Math.max(0, depth - 1);
      i++;
      continue;
    }

    if (depth === 0 && /[A-Za-z]/.test(ch) && (i === 0 || !/\w/.test(sql[i - 1]))) {
      const rest = sql.slice(i);
      const multi = rest.match(/^(GROUP\s+BY|ORDER\s+BY)\b/i);
      if (multi) {
        keywords.push({
          kw: multi[1].replace(/\s+/g, ' ').toUpperCase(),
          index: i,
          length: multi[0].length,
        });
        i += multi[0].length;
        continue;
      }
      const single = predicates
        ? rest.match(/^(AND|OR|BETWEEN|CASE)\b/i)
        : rest.match(/^(SELECT|FROM|WHERE|HAVING|UNION|INTERSECT|EXCEPT)\b/i);
      if (single) {
        keywords.push({
          kw: single[1].toUpperCase(),
          index: i,
          length: single[0].length,
        });
        i += single[0].length;
        continue;
      }
    }
    i++;
  }
  return keywords;
}

// Split FROM clause into base table + sequential JOIN clauses at depth 0
function splitFromAndJoins(fromClause) {
  const joinPositions = [];
  let depth = 0;
  let inStr = false;
  let i = 0;

  while (i < fromClause.length) {
    const ch = fromClause[i];
    if (inStr) {
      if (ch === "'") {
        if (fromClause[i + 1] === "'") i++;
        else inStr = false;
      }
      i++;
      continue;
    }
    if (ch === "'") {
      inStr = true;
      i++;
      continue;
    }
    if (ch === '(') {
      depth++;
      i++;
      continue;
    }
    if (ch === ')') {
      depth = Math.max(0, depth - 1);
      i++;
      continue;
    }
    if (depth === 0 && /[A-Za-z]/.test(ch) && (i === 0 || !/\w/.test(fromClause[i - 1]))) {
      const m = fromClause
        .slice(i)
        .match(/^((?:INNER|LEFT(?:\s+OUTER)?|RIGHT(?:\s+OUTER)?|FULL(?:\s+OUTER)?|CROSS)\s+JOIN|JOIN)\b/i);
      if (m) {
        joinPositions.push({ index: i, joinType: m[1].replace(/\s+/g, ' ').toUpperCase() });
        i += m[0].length;
        continue;
      }
    }
    i++;
  }

  if (joinPositions.length === 0) {
    return { baseFrom: fromClause.trim(), joins: [] };
  }

  const baseFrom = fromClause.slice(0, joinPositions[0].index).trim();
  const joins = [];
  for (let k = 0; k < joinPositions.length; k++) {
    const start = joinPositions[k].index;
    const end = k + 1 < joinPositions.length ? joinPositions[k + 1].index : fromClause.length;
    joins.push({
      joinType: joinPositions[k].joinType,
      clause: fromClause.slice(start, end).trim(),
    });
  }
  return { baseFrom, joins };
}

// Extract all (SELECT ...) subqueries from a clause (WHERE, HAVING, FROM, JOIN)
function extractSubqueries(clause, defaultKind = 'SUBQUERY') {
  const branches = [];
  let inStr = false;
  let i = 0;
  while (i < clause.length) {
    const ch = clause[i];
    if (inStr) {
      if (ch === "'") {
        if (clause[i + 1] === "'") i++;
        else inStr = false;
      }
      i++;
      continue;
    }
    if (ch === "'") {
      inStr = true;
      i++;
      continue;
    }
    if (ch === '(') {
      const closeIdx = findMatchingParen(clause, i);
      if (closeIdx > i) {
        const inner = clause.slice(i + 1, closeIdx).trim();
        if (/^SELECT\b/i.test(inner)) {
          const prefix = clause.slice(Math.max(0, i - 25), i).trim().toUpperCase();
          let kind = defaultKind;
          let label = 'Nhánh Subquery';

          if (/NOT\s+EXISTS$/.test(prefix)) {
            kind = 'NOT EXISTS';
            label = 'Nhánh NOT EXISTS';
          } else if (/EXISTS$/.test(prefix)) {
            kind = 'EXISTS';
            label = 'Nhánh EXISTS';
          } else if (/NOT\s+IN$/.test(prefix)) {
            kind = 'NOT IN';
            label = 'Nhánh NOT IN';
          } else if (/IN$/.test(prefix)) {
            kind = 'IN';
            label = 'Nhánh IN';
          } else if (/(?:ALL|ANY|SOME)$/.test(prefix)) {
            const op = prefix.match(/(ALL|ANY|SOME)$/)?.[1] || 'ANY';
            kind = op;
            label = `Nhánh ${op}`;
          } else if (/[=<>!]$/.test(prefix)) {
            kind = 'SCALAR';
            label = 'Nhánh Subquery giá trị';
          } else if (defaultKind === 'DERIVED') {
            const after = clause.slice(closeIdx + 1).trim();
            const aliasMatch = after.match(/^(?:AS\s+)?(\[?\w+\]?)/i);
            const alias = aliasMatch ? aliasMatch[1].replace(/^\[|\]$/g, '') : '';
            kind = 'DERIVED';
            label = alias ? `Bảng con (${alias})` : 'Bảng con (Derived Table)';
          }

          branches.push({ kind, label, sql: inner });
        } else {
          branches.push(...extractSubqueries(inner, defaultKind));
        }
        i = closeIdx + 1;
        continue;
      }
    }
    i++;
  }
  return branches.slice(0, 4);
}

// Parse a SELECT body into its top-level clauses
function parseSelectClauses(sql) {
  const kws = findTopLevelKeywords(sql);
  const hasTopSetOp = kws.some((k) => ['UNION', 'INTERSECT', 'EXCEPT'].includes(k.kw));
  const fromKw = kws.find((k) => k.kw === 'FROM');
  if (hasTopSetOp || !fromKw) {
    return null;
  }
  const getSlice = (kwName) => {
    const idx = kws.findIndex((k) => k.kw === kwName);
    if (idx < 0) return null;
    const start = kws[idx].index + kws[idx].length;
    const end = idx + 1 < kws.length ? kws[idx + 1].index : sql.length;
    return sql.slice(start, end).trim();
  };
  return {
    selectClause: getSlice('SELECT') || '*',
    fromClause: getSlice('FROM') || '',
    whereClause: getSlice('WHERE'),
    groupByClause: getSlice('GROUP BY'),
    havingClause: getSlice('HAVING'),
    orderByClause: getSlice('ORDER BY'),
  };
}

function branchPredicates(where) {
  // Preserve compound expressions whose ANDs may not be independent filters.
  if (/[[\]"]/.test(where)) return [where];
  const operators = findTopLevelKeywords(where, true);
  if (operators.some(op => op.kw !== 'AND')) return [where];
  const parts = [];
  let start = 0;
  for (const op of operators) {
    parts.push(where.slice(start, op.index).trim());
    start = op.index + op.length;
  }
  return [...parts, where.slice(start).trim()];
}

// Build sequential internal steps for a CTE or Subquery branch
function buildBranchSteps({
  branchGroup,
  branchTitle,
  kind,
  innerSql,
  targetNodeId,
  withPrefix,
  outerFromClause,
  depth = 1,
}) {
  const steps = [];
  const parsed = parseSelectClauses(innerSql);
  const isExistsKind = kind === 'EXISTS' || kind === 'NOT EXISTS';
  const isScalarKind = kind === 'SCALAR';

  if (parsed && parsed.fromClause) {
    const { baseFrom, joins } = splitFromAndJoins(parsed.fromClause);
    const hasMultiStep =
      joins.length > 0 ||
      Boolean(parsed.whereClause) ||
      Boolean(parsed.groupByClause) ||
      Boolean(parsed.havingClause) ||
      isExistsKind;

    if (hasMultiStep) {
      // B1. Subquery FROM
      steps.push({
        id: `${branchGroup}-from`,
        lane: 'branch',
        branchGroup,
        branchTitle,
        stage: 'FROM',
        title: `FROM ${shortSnippet(baseFrom, 40)}`,
        clause: `FROM ${shortSnippet(baseFrom, 100)}`,
        targetNodeId,
        sql: `${withPrefix}SELECT * FROM ${baseFrom}`,
      });

      // B2. Subquery JOINs
      let cumFrom = baseFrom;
      joins.forEach((j, idx) => {
        cumFrom += `\n${j.clause}`;
        const m = j.clause.match(/JOIN\s+([^\s(]+(?:\s+(?:AS\s+)?\w+)?)/i);
        const shortTarget = m ? m[1].replace(/\s+ON$/i, '') : shortSnippet(j.clause, 32);
        steps.push({
          id: `${branchGroup}-join-${idx + 1}`,
          lane: 'branch',
          branchGroup,
          branchTitle,
          stage: j.joinType,
          title: `${j.joinType} ${shortTarget}`,
          clause: shortSnippet(j.clause, 105),
          targetNodeId,
          sql: `${withPrefix}SELECT * FROM ${cumFrom}`,
        });
      });

      // Keep each nested predicate attached to the filter that consumes it.
      if (parsed.whereClause) {
        const predicates = branchPredicates(parsed.whereClause);
        predicates.forEach((predicate, part) => {
          const filterId = `${branchGroup}-where${part ? '-' + (part + 1) : ''}`;
          const cumulative = predicates.slice(0, part + 1).join(' AND ');
          const children = depth < 8 ? extractSubqueries(predicate) : [];
          children.forEach((child, index) => {
            const suffix = children.length > 1 ? ` #${index + 1}` : '';
            // A repeated unaliased table in the child hides the parent's table.
            // Avoid multiplying rows by an outer binding the child cannot reference.
            const childFrom = parseSelectClauses(child.sql)?.fromClause || '';
            const parentTable = parsed.fromClause.trim();
            const shadowsParent = /^\w+$/.test(parentTable) && new RegExp(
              '(?:^|\\bJOIN\\s+)' + parentTable + '(?=\\s+(?:ON|JOIN|INNER|LEFT|RIGHT|FULL|CROSS)\\b|$)', 'i'
            ).test(childFrom);
            steps.push(...buildBranchSteps({
              branchGroup: `${filterId}-subq-${index + 1}`,
              branchTitle: `${branchTitle} → ${child.kind}${suffix}`,
              kind: child.kind,
              innerSql: child.sql,
              targetNodeId: filterId,
              withPrefix,
              outerFromClause: outerFromClause && shadowsParent ? outerFromClause : outerFromClause
                ? `${outerFromClause} CROSS JOIN ${parsed.fromClause}`
                : parsed.fromClause,
              depth: depth + 1,
            }));
          });
          const label = part ? 'AND' : 'WHERE';
          const display = children.reduce((text, child) =>
            text.replace(child.sql, '…'), predicate);
          steps.push({
            id: filterId,
            lane: 'branch',
            branchGroup,
            branchTitle,
            stage: 'WHERE',
            title: `Điều kiện ${part + 1}/${predicates.length}`,
            preview: `${label} ${display}`,
            clause: `${label} ${predicate}`,
            targetNodeId,
            sql: `${withPrefix}SELECT * FROM ${parsed.fromClause}\nWHERE ${cumulative}`,
          });
          // Preserve SQL name resolution when an inner table shadows an outer one.
          if (outerFromClause) {
            steps.push({
              ...steps[steps.length - 1],
              fallbackForId: filterId,
              isCorrelated: true,
              sql: `${withPrefix}SELECT (SELECT COUNT(*) FROM ${parsed.fromClause}
                WHERE ${cumulative}) AS _SoDongKhop, * FROM ${outerFromClause}`,
            });
          }
        });
      }

      // B4. Subquery GROUP BY
      if (parsed.groupByClause) {
        const wPart = parsed.whereClause ? `\nWHERE ${parsed.whereClause}` : '';
        steps.push({
          id: `${branchGroup}-group`,
          lane: 'branch',
          branchGroup,
          branchTitle,
          stage: 'GROUP BY',
          title: 'Gom nhóm nhánh (GROUP BY)',
          clause: `GROUP BY ${shortSnippet(parsed.groupByClause, 95)}`,
          targetNodeId,
          sql: `${withPrefix}SELECT ${parsed.groupByClause}, COUNT(*) AS _SoDongTrongNhom FROM ${parsed.fromClause}${wPart}\nGROUP BY ${parsed.groupByClause}`,
        });
      }

      // B5. Subquery HAVING
      if (parsed.havingClause && parsed.groupByClause) {
        const wPart = parsed.whereClause ? `\nWHERE ${parsed.whereClause}` : '';
        steps.push({
          id: `${branchGroup}-having`,
          lane: 'branch',
          branchGroup,
          branchTitle,
          stage: 'HAVING',
          title: 'Lọc nhóm nhánh (HAVING)',
          clause: `HAVING ${shortSnippet(parsed.havingClause, 95)}`,
          targetNodeId,
          sql: `${withPrefix}SELECT ${parsed.groupByClause}, COUNT(*) AS _SoDongTrongNhom FROM ${parsed.fromClause}${wPart}\nGROUP BY ${parsed.groupByClause}\nHAVING ${parsed.havingClause}`,
        });
      }
    }
  }

  // Final output step of this branch:
  if (isExistsKind && outerFromClause) {
    // A plain SELECT 1 retains one row per match. More complex projections
    // (aggregates, TOP, set operations) use the exact boolean result alone.
    const countSql = parsed && /^1$/.test(parsed.selectClause) &&
      !parsed.groupByClause && !parsed.havingClause && !parsed.orderByClause
      ? `(SELECT COUNT(*) FROM ${parsed.fromClause}${parsed.whereClause ? ' WHERE ' + parsed.whereClause : ''}) AS _SoDongKhop, `
      : '';
    const colAlias = kind === 'NOT EXISTS' ? '_KetQua_NOT_EXISTS' : '_KetQua_EXISTS';
    steps.push({
      id: `${branchGroup}-eval`,
      lane: 'branch',
      branchGroup,
      branchTitle,
      isCorrelated: true,
      stage: kind,
      title: kind === 'NOT EXISTS' ? 'Đúng khi không có dòng khớp' : 'Đúng khi có ít nhất 1 dòng khớp',
      clause: `${kind} (${innerSql})`,
      targetNodeId,
      sql: `${withPrefix}SELECT CASE WHEN ${kind} (${innerSql}) THEN N'TRUE' ELSE N'FALSE' END AS ${colAlias}, ${countSql}* FROM ${outerFromClause}`,
    });
  } else {
    // Try standalone subquery result
    steps.push({
      id: `${branchGroup}-result`,
      lane: 'branch',
      branchGroup,
      branchTitle,
      stage: kind === 'CTE' ? 'CTE' : kind === 'DERIVED' ? 'DERIVED' : 'SUBQUERY',
      title:
        kind === 'CTE'
          ? `Kết quả ${branchTitle}`
          : kind === 'DERIVED'
          ? `Kết quả ${branchTitle}`
          : `Kết quả ${branchTitle}`,
      clause: shortSnippet(innerSql, 110),
      targetNodeId,
      sql: `${withPrefix}${innerSql}`,
    });

    // If scalar subquery might be correlated, also add a fallback correlated evaluation step
    if (isScalarKind && outerFromClause) {
      steps.push({
        id: `${branchGroup}-corr-eval`,
        lane: 'branch',
        branchGroup,
        branchTitle,
        isCorrelated: true,
        fallbackForId: `${branchGroup}-result`,
        stage: 'SUBQUERY',
        title: 'Giá trị Subquery theo từng dòng ngoài',
        clause: `(${shortSnippet(innerSql, 100)})`,
        targetNodeId,
        sql: `${withPrefix}SELECT (${innerSql}) AS _GiaTriSubquery, * FROM ${outerFromClause}`,
      });
    }
  }

  return steps;
}

function packResultSet(rs) {
  if (!rs) return { columns: [], rows: [], rowCount: 0, truncated: false };
  const allRows = rs.rows || [];
  return {
    columns: rs.columns || [],
    rows: allRows.slice(0, MAX_PREVIEW_ROWS),
    rowCount: allRows.length,
    truncated: allRows.length > MAX_PREVIEW_ROWS,
  };
}

function shortSnippet(text, max = 90) {
  const clean = (text || '').replace(/\s+/g, ' ').trim();
  return clean.length > max ? clean.slice(0, max - 1) + '…' : clean;
}

async function traceSelectQuery(db, cleanedSql) {
  const { ctePrefix, ctes, mainSql } = extractCtes(cleanedSql);
  const kws = findTopLevelKeywords(mainSql);

  // If top-level has set ops (UNION/INTERSECT/EXCEPT), trace as simple final step
  const hasTopSetOp = kws.some((k) => ['UNION', 'INTERSECT', 'EXCEPT'].includes(k.kw));
  const fromKw = kws.find((k) => k.kw === 'FROM');

  if (hasTopSetOp || !fromKw) {
    const seq = await runSequenceInSandbox(db.schemaSql, [cleanedSql], '', true);
    if (!seq.ok || !seq.results[0]?.ok) {
      return { ok: false, error: seq.results[0]?.error || seq.error || 'Không thể thực thi truy vấn.' };
    }
    const rs = packResultSet(seq.results[0].resultSets[seq.results[0].resultSets.length - 1]);
    return {
      ok: true,
      mode: 'select',
      nodes: [
        {
          id: 's1',
          lane: 'main',
          stepNumber: 1,
          stage: 'SELECT',
          title: 'Kết quả truy vấn',
          clause: shortSnippet(cleanedSql, 120),
          ...rs,
        },
      ],
      edges: [],
    };
  }

  const getSlice = (kwName) => {
    const idx = kws.findIndex((k) => k.kw === kwName);
    if (idx < 0) return null;
    const start = kws[idx].index + kws[idx].length;
    const end = idx + 1 < kws.length ? kws[idx + 1].index : mainSql.length;
    return mainSql.slice(start, end).trim();
  };

  const selectClause = getSlice('SELECT') || '*';
  const fromClause = getSlice('FROM') || '';
  const whereClause = getSlice('WHERE');
  const groupByClause = getSlice('GROUP BY');
  const havingClause = getSlice('HAVING');
  const orderByClause = getSlice('ORDER BY');

  const { baseFrom, joins } = splitFromAndJoins(fromClause);
  const fromSubqueries = extractSubqueries(baseFrom, 'DERIVED');
  const whereSubqueries = whereClause ? extractSubqueries(whereClause, 'SUBQUERY') : [];
  const havingSubqueries = havingClause ? extractSubqueries(havingClause, 'SUBQUERY') : [];

  const withPrefix = ctePrefix ? `${ctePrefix}\n` : '';
  const planSteps = [];

  // 1. CTE branches (with internal sequential steps)
  ctes.forEach((cte, idx) => {
    const priorPrefix =
      idx > 0
        ? `WITH ${ctes
            .slice(0, idx)
            .map((c) => `${c.name} AS (${c.bodySql})`)
            .join(', ')}\n`
        : '';
    planSteps.push(
      ...buildBranchSteps({
        branchGroup: `cte-${idx + 1}`,
        branchTitle: `CTE: ${cte.name}`,
        kind: 'CTE',
        innerSql: cte.bodySql,
        targetNodeId: 'step-from',
        withPrefix: priorPrefix,
        outerFromClause: null,
      })
    );
  });

  // 2. Derived-table subqueries in base FROM
  fromSubqueries.forEach((sq, idx) => {
    planSteps.push(
      ...buildBranchSteps({
        branchGroup: `from-subq-${idx + 1}`,
        branchTitle: sq.label,
        kind: 'DERIVED',
        innerSql: sq.sql,
        targetNodeId: 'step-from',
        withPrefix,
        outerFromClause: null,
      })
    );
  });

  // 3. Main FROM node
  planSteps.push({
    id: 'step-from',
    lane: 'main',
    stage: 'FROM',
    title: `FROM ${shortSnippet(baseFrom, 45)}`,
    clause: `FROM ${shortSnippet(baseFrom, 100)}`,
    sql: `${withPrefix}SELECT * FROM ${baseFrom}`,
  });

  // 4. Sequential JOIN nodes (+ any derived-table subquery inside JOIN)
  let cumulativeFrom = baseFrom;
  joins.forEach((j, idx) => {
    const joinNodeId = `step-join-${idx + 1}`;
    const joinSubqueries = extractSubqueries(j.clause, 'DERIVED');
    joinSubqueries.forEach((sq, sIdx) => {
      planSteps.push(
        ...buildBranchSteps({
          branchGroup: `join-${idx + 1}-subq-${sIdx + 1}`,
          branchTitle: sq.label,
          kind: 'DERIVED',
          innerSql: sq.sql,
          targetNodeId: joinNodeId,
          withPrefix,
          outerFromClause: null,
        })
      );
    });

    cumulativeFrom += `\n${j.clause}`;
    const targetNameMatch = j.clause.match(/JOIN\s+([^\s(]+(?:\s+(?:AS\s+)?\w+)?)/i);
    const shortTarget = targetNameMatch ? targetNameMatch[1] : shortSnippet(j.clause, 35);
    planSteps.push({
      id: joinNodeId,
      lane: 'main',
      stage: j.joinType,
      title: `${j.joinType} ${shortTarget}`,
      clause: shortSnippet(j.clause, 110),
      sql: `${withPrefix}SELECT * FROM ${cumulativeFrom}`,
    });
  });

  // 5. WHERE subquery branches (EXISTS, NOT EXISTS, IN, NOT IN, ANY/ALL, scalar)
  if (whereClause) {
    whereSubqueries.forEach((sq, idx) => {
      const suffix = whereSubqueries.length > 1 ? ` #${idx + 1}` : '';
      planSteps.push(
        ...buildBranchSteps({
          branchGroup: `where-subq-${idx + 1}`,
          branchTitle: `${sq.label}${suffix}`,
          kind: sq.kind,
          innerSql: sq.sql,
          targetNodeId: 'step-where',
          withPrefix,
          outerFromClause: fromClause,
        })
      );
    });

    planSteps.push({
      id: 'step-where',
      lane: 'main',
      stage: 'WHERE',
      title: 'Lọc dữ liệu (WHERE)',
      clause: `WHERE ${shortSnippet(whereClause, 110)}`,
      sql: `${withPrefix}SELECT * FROM ${fromClause}\nWHERE ${whereClause}`,
    });
  }

  // 6. GROUP BY node
  if (groupByClause) {
    const wherePart = whereClause ? `\nWHERE ${whereClause}` : '';
    planSteps.push({
      id: 'step-group',
      lane: 'main',
      stage: 'GROUP BY',
      title: 'Gom nhóm (GROUP BY)',
      clause: `GROUP BY ${shortSnippet(groupByClause, 100)}`,
      sql: `${withPrefix}SELECT ${groupByClause}, COUNT(*) AS _SoDongTrongNhom FROM ${fromClause}${wherePart}\nGROUP BY ${groupByClause}`,
    });
  }

  // 7. HAVING node (+ any HAVING subquery branches)
  if (havingClause && groupByClause) {
    havingSubqueries.forEach((sq, idx) => {
      const suffix = havingSubqueries.length > 1 ? ` #${idx + 1}` : '';
      planSteps.push(
        ...buildBranchSteps({
          branchGroup: `having-subq-${idx + 1}`,
          branchTitle: `${sq.label}${suffix}`,
          kind: sq.kind,
          innerSql: sq.sql,
          targetNodeId: 'step-having',
          withPrefix,
          outerFromClause: fromClause,
        })
      );
    });

    const wherePart = whereClause ? `\nWHERE ${whereClause}` : '';
    planSteps.push({
      id: 'step-having',
      lane: 'main',
      stage: 'HAVING',
      title: 'Lọc nhóm (HAVING)',
      clause: `HAVING ${shortSnippet(havingClause, 100)}`,
      sql: `${withPrefix}SELECT ${groupByClause}, COUNT(*) AS _SoDongTrongNhom FROM ${fromClause}${wherePart}\nGROUP BY ${groupByClause}\nHAVING ${havingClause}`,
    });
  }

  // 8. Final SELECT (+ ORDER BY / TOP / DISTINCT)
  const hasTop = /\bTOP\b/i.test(selectClause);
  const hasDistinct = /^\s*DISTINCT\b/i.test(selectClause);
  const finalTitle = hasTop
    ? 'SELECT + TOP / ORDER BY (Kết quả)'
    : orderByClause
    ? 'SELECT + ORDER BY (Kết quả)'
    : hasDistinct
    ? 'SELECT DISTINCT (Kết quả)'
    : 'SELECT (Chiếu cột kết quả)';

  planSteps.push({
    id: 'step-select',
    lane: 'main',
    stage: 'SELECT',
    title: finalTitle,
    clause: `SELECT ${shortSnippet(selectClause, 100)}${orderByClause ? ` ORDER BY ${shortSnippet(orderByClause, 45)}` : ''}`,
    sql: cleanedSql,
  });

  // Execute all steps in ONE sandbox lock (readOnlySequence = true -> super fast!)
  const seq = await runSequenceInSandbox(
    db.schemaSql,
    planSteps.map((s) => s.sql),
    '',
    true
  );

  if (!seq.ok) {
    return { ok: false, error: seq.error || 'Lỗi chạy phân tích luồng.' };
  }

  // Final query must succeed
  const finalRes = seq.results[seq.results.length - 1];
  if (!finalRes || !finalRes.ok) {
    return { ok: false, error: finalRes?.error || 'Câu lệnh SQL có lỗi cú pháp hoặc thực thi.' };
  }

  const nodes = [];
  const edges = [];
  const succeededIds = new Set();
  const branchPrevByGroup = new Map();
  const branchStepCountByGroup = new Map();
  let mainStepNum = 0;
  let prevMainNode = null;
  let previousRows = [];

  planSteps.forEach((step, idx) => {
    const r = seq.results[idx];
    // Skip fallback step if its primary step already succeeded
    if (step.fallbackForId && succeededIds.has(step.fallbackForId)) return;
    // If an intermediate branch/step failed (e.g., correlated WHERE run standalone), skip gracefully
    if (!r || !r.ok) return;

    succeededIds.add(step.id);
    const rs = packResultSet(r.resultSets[r.resultSets.length - 1]);
    if (step.lane === 'main') {
      mainStepNum++;
      const delta = prevMainNode !== null ? rs.rowCount - prevMainNode.rowCount : null;
      const node = {
        id: step.id,
        lane: 'main',
        stepNumber: mainStepNum,
        stage: step.stage,
        title: step.title,
        clause: step.clause,
        delta,
        ...rs,
      };
      nodes.push(node);
      if (prevMainNode) {
        edges.push({
          from: prevMainNode.id,
          to: node.id,
          label: `${prevMainNode.rowCount} dòng`,
        });
      }
      const outputRows = r.resultSets.at(-1)?.rows || [];
      if (step.stage === 'WHERE' && prevMainNode && JSON.stringify(prevMainNode.columns) === JSON.stringify(rs.columns)) {
        const counts = new Map();
        for (const row of outputRows) {
          const key = JSON.stringify(row);
          counts.set(key, (counts.get(key) || 0) + 1);
        }
        node.decisions = previousRows.slice(0, MAX_PREVIEW_ROWS).map(row => {
          const key = JSON.stringify(row);
          const keep = (counts.get(key) || 0) > 0;
          if (keep) counts.set(key, counts.get(key) - 1);
          return [keep ? 'TRUE' : 'FALSE', ...row];
        });
        node.preview = `${rs.rowCount} giữ lại · ${previousRows.length - rs.rowCount} loại`;
      }
      previousRows = outputRows;
      prevMainNode = node;
    } else {
      const grp = step.branchGroup || step.id;
      const prevInBranch = branchPrevByGroup.get(grp) || null;
      const bStep = (branchStepCountByGroup.get(grp) || 0) + 1;
      branchStepCountByGroup.set(grp, bStep);
      const delta =
        prevInBranch !== null && !step.isCorrelated ? rs.rowCount - prevInBranch.rowCount : null;

      const node = {
        id: step.id,
        lane: 'branch',
        preview: step.preview,
        stepNumber: null,
        branchGroup: grp,
        branchTitle: step.branchTitle || step.title,
        branchStepNumber: bStep,
        isCorrelated: Boolean(step.isCorrelated),
        stage: step.stage,
        title: step.title,
        clause: step.clause,
        targetNodeId: step.targetNodeId,
        delta,
        ...rs,
      };
      nodes.push(node);

      if (step.stage === 'EXISTS' || step.stage === 'NOT EXISTS') {
        const matches = r.resultSets.at(-1).rows.filter(row => row[0] === 'TRUE').length;
        node.preview = `${matches} TRUE · ${rs.rowCount - matches} FALSE`;
      }
      if (prevInBranch) {
        edges.push({
          from: prevInBranch.id,
          to: node.id,
          label: `${prevInBranch.rowCount} dòng`,
          isBranch: true,
        });
      }
      branchPrevByGroup.set(grp, node);
    }
  });

  // If a preview failed, attach to the nearest available parent result.
  for (const node of nodes) {
    if (node.targetNodeId && !succeededIds.has(node.targetNodeId)) {
      const parent = planSteps.find(step => step.id === node.targetNodeId);
      node.targetNodeId = branchPrevByGroup.get(parent?.branchGroup)?.id;
    }
  }
  for (const lastBranchNode of branchPrevByGroup.values()) {
    if (lastBranchNode.targetNodeId) {
      edges.push({
        from: lastBranchNode.id,
        to: lastBranchNode.targetNodeId,
        label: `${lastBranchNode.rowCount} dòng`,
        isBranch: true,
      });
    }
  }

  return { ok: true, mode: 'select', nodes, edges };
}

async function traceDmlQuery(db, cleanedSql) {
  const isUpdate = /^UPDATE\b/i.test(cleanedSql);
  const targetMatch = isUpdate
    ? cleanedSql.match(/^UPDATE\s+(?:(?:\w+)\s+SET\b[\s\S]*?\bFROM\s+(\[?\w+\]?)|(\[?\w+\]?))/i)
    : cleanedSql.match(/^DELETE\s+(?:(?:\w+\s+)?FROM\s+)?(\[?\w+\]?)/i);

  const tableName = (targetMatch?.[1] || targetMatch?.[2] || '').replace(/^\[|\]$/g, '');
  const validTable = (db.tables || []).find(
    (t) => t.name.toLowerCase() === tableName.toLowerCase()
  );

  if (!validTable) {
    const seq = await runSequenceInSandbox(db.schemaSql, [cleanedSql], '', false);
    if (!seq.ok || !seq.results[0]?.ok) {
      return { ok: false, error: seq.results[0]?.error || seq.error };
    }
    return {
      ok: true,
      mode: 'dml',
      nodes: [
        {
          id: 'dml-1',
          lane: 'main',
          stepNumber: 1,
          stage: isUpdate ? 'UPDATE' : 'DELETE',
          title: `Thực thi ${isUpdate ? 'UPDATE' : 'DELETE'}`,
          clause: shortSnippet(cleanedSql, 120),
          columns: ['KetQua'],
          rows: [[`${seq.results[0].rowsAffected} dòng bị ảnh hưởng`]],
          rowCount: seq.results[0].rowsAffected,
          delta: null,
        },
      ],
      edges: [],
    };
  }

  const tName = validTable.name;
  const seq = await runSequenceInSandbox(
    db.schemaSql,
    [`SELECT * FROM [${tName}]`, cleanedSql, `SELECT * FROM [${tName}]`],
    '',
    false
  );

  if (!seq.ok || !seq.results[1]?.ok) {
    return { ok: false, error: seq.results[1]?.error || seq.error || 'Lỗi thực thi DML.' };
  }

  const beforeRs = packResultSet(seq.results[0].resultSets[0]);
  const affected = seq.results[1].rowsAffected || 0;
  const afterRs = packResultSet(seq.results[2].resultSets[0]);

  return {
    ok: true,
    mode: 'dml',
    nodes: [
      {
        id: 'dml-before',
        lane: 'main',
        stepNumber: 1,
        stage: 'BEFORE',
        title: `Trước lệnh — bảng ${tName}`,
        clause: `SELECT * FROM ${tName}`,
        delta: null,
        ...beforeRs,
      },
      {
        id: 'dml-exec',
        lane: 'main',
        stepNumber: 2,
        stage: isUpdate ? 'UPDATE' : 'DELETE',
        title: `${isUpdate ? 'Cập nhật' : 'Xóa'} (${affected} dòng tác động)`,
        clause: shortSnippet(cleanedSql, 120),
        delta: afterRs.rowCount - beforeRs.rowCount,
        columns: ['TacVu', 'SoDongAnhHuong'],
        rows: [[isUpdate ? 'UPDATE' : 'DELETE', affected]],
        rowCount: affected,
        truncated: false,
      },
      {
        id: 'dml-after',
        lane: 'main',
        stepNumber: 3,
        stage: 'AFTER',
        title: `Sau lệnh — bảng ${tName}`,
        clause: `SELECT * FROM ${tName}`,
        delta: afterRs.rowCount - beforeRs.rowCount,
        ...afterRs,
      },
    ],
    edges: [
      { from: 'dml-before', to: 'dml-exec', label: `${beforeRs.rowCount} dòng` },
      { from: 'dml-exec', to: 'dml-after', label: `${affected} tác động` },
    ],
  };
}

async function traceQueryExecution(db, userSql) {
  const check = validateUserSql(userSql);
  if (!check.valid) {
    return { ok: false, error: check.reason };
  }

  const cleaned = stripComments(userSql);
  const t0 = Date.now();

  let out;
  if (/^(SELECT|WITH)\b/i.test(cleaned)) {
    out = await traceSelectQuery(db, cleaned);
  } else if (/^(UPDATE|DELETE)\b/i.test(cleaned)) {
    out = await traceDmlQuery(db, cleaned);
  } else {
    const seq = await runSequenceInSandbox(db.schemaSql, [cleaned], '', false);
    if (!seq.ok || !seq.results[0]?.ok) {
      return { ok: false, error: seq.results[0]?.error || seq.error };
    }
    out = {
      ok: true,
      mode: 'other',
      nodes: [
        {
          id: 'step-1',
          lane: 'main',
          stepNumber: 1,
          stage: 'DDL / TRIGGER',
          title: 'Thực thi thành công',
          clause: shortSnippet(cleaned, 120),
          columns: ['TrangThai'],
          rows: [['Đã áp dụng vào sandbox an toàn']],
          rowCount: 1,
          delta: null,
          truncated: false,
        },
      ],
      edges: [],
    };
  }

  return { ...out, durationMs: Date.now() - t0 };
}

module.exports = { traceQueryExecution };
