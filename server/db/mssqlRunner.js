const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const SERVER_INSTANCE = process.env.MSSQL_INSTANCE || '.\\SQLEXPRESS';
const SANDBOX_DB = process.env.MSSQL_SANDBOX_DB || 'SQLTrainer_Sandbox';
const PS_SCRIPT = path.join(__dirname, 'sqlExec.ps1');

const FORBIDDEN_PATTERNS = [
  /\bDROP\s+DATABASE\b/i,
  /\bCREATE\s+DATABASE\b/i,
  /\bALTER\s+DATABASE\b/i,
  /\bUSE\s+\[?\w+\]?/i,
  /\bxp_\w+/i,
  /\bsp_configure\b/i,
  /\bSHUTDOWN\b/i,
  /\bOPENROWSET\b/i,
  /\bOPENDATASOURCE\b/i,
  /\bBULK\s+INSERT\b/i,
  /\bBACKUP\s+/i,
  /\bRESTORE\s+/i,
  /\bRECONFIGURE\b/i,
  /\bmaster\s*\.\s*dbo\b/i,
  /\bmsdb\s*\.\s*dbo\b/i,
  /\bsys\s*\.\s*server/i,
];

const RESET_SANDBOX_SQL = `
DECLARE @sql NVARCHAR(MAX) = N'';

-- Drop all user triggers
SELECT @sql += N'DROP TRIGGER ' + QUOTENAME(OBJECT_SCHEMA_NAME(t.object_id)) + N'.' + QUOTENAME(t.name) + N';' + CHAR(10)
FROM sys.triggers t
WHERE t.is_ms_shipped = 0 AND t.parent_class = 1;

-- Drop all foreign keys
SELECT @sql += N'ALTER TABLE ' + QUOTENAME(OBJECT_SCHEMA_NAME(fk.parent_object_id)) + N'.' + QUOTENAME(OBJECT_NAME(fk.parent_object_id))
    + N' DROP CONSTRAINT ' + QUOTENAME(fk.name) + N';' + CHAR(10)
FROM sys.foreign_keys fk;

-- Drop all user views
SELECT @sql += N'DROP VIEW ' + QUOTENAME(SCHEMA_NAME(v.schema_id)) + N'.' + QUOTENAME(v.name) + N';' + CHAR(10)
FROM sys.views v;

-- Drop all user procedures
SELECT @sql += N'DROP PROCEDURE ' + QUOTENAME(SCHEMA_NAME(p.schema_id)) + N'.' + QUOTENAME(p.name) + N';' + CHAR(10)
FROM sys.procedures p
WHERE p.is_ms_shipped = 0;

-- Drop all user functions
SELECT @sql += N'DROP FUNCTION ' + QUOTENAME(SCHEMA_NAME(o.schema_id)) + N'.' + QUOTENAME(o.name) + N';' + CHAR(10)
FROM sys.objects o
WHERE o.type IN ('FN', 'IF', 'TF') AND o.is_ms_shipped = 0;

-- Drop all user tables
SELECT @sql += N'DROP TABLE ' + QUOTENAME(SCHEMA_NAME(tb.schema_id)) + N'.' + QUOTENAME(tb.name) + N';' + CHAR(10)
FROM sys.tables tb
WHERE tb.is_ms_shipped = 0;

IF LEN(@sql) > 0 EXEC sp_executesql @sql;
`;

// Simple async mutex so only one sandbox run executes at a time
let queue = Promise.resolve();
function withSandboxLock(fn) {
  const next = queue.then(fn, fn);
  queue = next.catch(() => {});
  return next;
}

function stripSqlComments(sql) {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/--.*$/gm, ' ');
}

function validateUserSql(sql) {
  if (!sql || !sql.trim()) {
    return { valid: false, reason: 'Vui lòng nhập câu lệnh SQL.' };
  }
  if (sql.length > 20000) {
    return { valid: false, reason: 'Câu lệnh SQL quá dài (giới hạn 20.000 ký tự).' };
  }
  const cleaned = stripSqlComments(sql);
  for (const rx of FORBIDDEN_PATTERNS) {
    if (rx.test(cleaned)) {
      return {
        valid: false,
        reason: 'Câu lệnh chứa từ khóa hệ thống bị chặn trong sandbox an toàn.',
      };
    }
  }
  return { valid: true };
}

function execSqlFile(database, sqlText, timeoutSeconds = 6) {
  return new Promise((resolve) => {
    const tmpFile = path.join(
      os.tmpdir(),
      `sqltrainer_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.sql`
    );
    fs.writeFileSync(tmpFile, sqlText, 'utf8');

    execFile(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-ExecutionPolicy',
        'Bypass',
        '-File',
        PS_SCRIPT,
        '-ServerInstance',
        SERVER_INSTANCE,
        '-Database',
        database,
        '-ScriptPath',
        tmpFile,
        '-TimeoutSeconds',
        String(timeoutSeconds),
      ],
      { maxBuffer: 20 * 1024 * 1024, timeout: (timeoutSeconds + 10) * 1000 },
      (err, stdout, stderr) => {
        try {
          fs.unlinkSync(tmpFile);
        } catch (_) {}

        const raw = (stdout || '').trim();
        if (raw) {
          // Take the last JSON line in case anything preceded it
          const lastBrace = raw.lastIndexOf('{"ok":');
          const jsonStr = lastBrace >= 0 ? raw.slice(lastBrace) : raw;
          try {
            const parsed = JSON.parse(jsonStr);
            return resolve(parsed);
          } catch (_) {}
        }
        resolve({
          ok: false,
          error: (stderr || (err && err.message) || 'Không thể kết nối SQL Server.').trim(),
          messages: [],
          resultSets: [],
          rowsAffected: 0,
        });
      }
    );
  });
}

let sandboxReady = false;

async function ensureSandboxDb() {
  if (sandboxReady) return { ok: true };
  const sql = `
IF DB_ID(N'${SANDBOX_DB}') IS NULL
BEGIN
    CREATE DATABASE [${SANDBOX_DB}];
END
SELECT @@VERSION AS Version;
`;
  const res = await execSqlFile('master', sql, 10);
  if (res.ok) {
    sandboxReady = true;
  }
  return res;
}

async function resetAndSeed(schemaSql, extraSeedSql = '') {
  await ensureSandboxDb();
  const combined = [RESET_SANDBOX_SQL, 'GO', schemaSql, extraSeedSql ? `GO\n${extraSeedSql}` : ''].join('\n');
  return execSqlFile(SANDBOX_DB, combined, 12);
}

async function runUserSql(schemaSql, userSql, extraSeedSql = '') {
  const check = validateUserSql(userSql);
  if (!check.valid) {
    return {
      ok: false,
      error: check.reason,
      messages: [],
      resultSets: [],
      rowsAffected: 0,
    };
  }

  return withSandboxLock(async () => {
    const seedRes = await resetAndSeed(schemaSql, extraSeedSql);
    if (!seedRes.ok) {
      return {
        ok: false,
        error: `Lỗi khởi tạo sandbox: ${seedRes.error}`,
        messages: [],
        resultSets: [],
        rowsAffected: 0,
      };
    }
    return execSqlFile(SANDBOX_DB, userSql, 6);
  });
}

async function runSequenceInSandbox(schemaSql, steps, extraSeedSql = '') {
  return withSandboxLock(async () => {
    const seedRes = await resetAndSeed(schemaSql, extraSeedSql);
    if (!seedRes.ok) {
      return { ok: false, error: `Lỗi khởi tạo sandbox: ${seedRes.error}`, results: [] };
    }
    const results = [];
    for (const stepSql of steps) {
      const r = await execSqlFile(SANDBOX_DB, stepSql, 6);
      results.push(r);
    }
    return { ok: true, results };
  });
}

async function getHealth() {
  return withSandboxLock(async () => {
    const res = await ensureSandboxDb();
    return {
      ok: res.ok,
      engine: 'SQL Server (T-SQL)',
      instance: SERVER_INSTANCE,
      sandboxDb: SANDBOX_DB,
      version: res.resultSets?.[0]?.rows?.[0]?.[0] || null,
      error: res.error || null,
    };
  });
}

module.exports = {
  SERVER_INSTANCE,
  SANDBOX_DB,
  validateUserSql,
  runUserSql,
  runSequenceInSandbox,
  getHealth,
};
