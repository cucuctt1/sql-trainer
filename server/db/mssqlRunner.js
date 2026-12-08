const { spawn } = require('child_process');
const path = require('path');
const crypto = require('crypto');

const SERVER_INSTANCE = process.env.MSSQL_INSTANCE || '.\\SQLEXPRESS';
const SANDBOX_DB = process.env.MSSQL_SANDBOX_DB || 'SQLTrainer_Sandbox';
const WORKER_SCRIPT = path.join(__dirname, 'sqlWorker.ps1');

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

const WRITE_SQL_PATTERN = /\b(INSERT|UPDATE|DELETE|MERGE|ALTER|CREATE|DROP|TRUNCATE|EXEC|EXECUTE)\b/i;

const RESET_SANDBOX_SQL = `
DECLARE @sql NVARCHAR(MAX) = N'';
SELECT @sql += N'DROP TRIGGER ' + QUOTENAME(OBJECT_SCHEMA_NAME(t.object_id)) + N'.' + QUOTENAME(t.name) + N';' + CHAR(10)
FROM sys.triggers t WHERE t.is_ms_shipped = 0 AND t.parent_class = 1;
SELECT @sql += N'ALTER TABLE ' + QUOTENAME(OBJECT_SCHEMA_NAME(fk.parent_object_id)) + N'.' + QUOTENAME(OBJECT_NAME(fk.parent_object_id))
    + N' DROP CONSTRAINT ' + QUOTENAME(fk.name) + N';' + CHAR(10)
FROM sys.foreign_keys fk;
SELECT @sql += N'DROP VIEW ' + QUOTENAME(SCHEMA_NAME(v.schema_id)) + N'.' + QUOTENAME(v.name) + N';' + CHAR(10)
FROM sys.views v;
SELECT @sql += N'DROP PROCEDURE ' + QUOTENAME(SCHEMA_NAME(p.schema_id)) + N'.' + QUOTENAME(p.name) + N';' + CHAR(10)
FROM sys.procedures p WHERE p.is_ms_shipped = 0;
SELECT @sql += N'DROP FUNCTION ' + QUOTENAME(SCHEMA_NAME(o.schema_id)) + N'.' + QUOTENAME(o.name) + N';' + CHAR(10)
FROM sys.objects o WHERE o.type IN ('FN', 'IF', 'TF') AND o.is_ms_shipped = 0;
SELECT @sql += N'DROP TABLE ' + QUOTENAME(SCHEMA_NAME(tb.schema_id)) + N'.' + QUOTENAME(tb.name) + N';' + CHAR(10)
FROM sys.tables tb WHERE tb.is_ms_shipped = 0;
IF LEN(@sql) > 0 EXEC sp_executesql @sql;
`;

// Async mutex for sandbox access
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

function isReadOnlySql(sql) {
  const cleaned = stripSqlComments(sql).trim();
  if (!cleaned) return true;
  return !WRITE_SQL_PATTERN.test(cleaned);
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

// Persistent PowerShell/.NET SqlConnection worker
class PersistentSqlWorker {
  constructor() {
    this.proc = null;
    this.readyPromise = null;
    this.reqId = 0;
    this.pending = new Map();
    this.buffer = '';
  }

  ensureStarted() {
    if (this.proc && !this.proc.killed && this.readyPromise) {
      return this.readyPromise;
    }

    this.readyPromise = new Promise((resolve, reject) => {
      const proc = spawn(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-ExecutionPolicy',
          'Bypass',
          '-File',
          WORKER_SCRIPT,
          '-ServerInstance',
          SERVER_INSTANCE,
          '-Database',
          'master',
        ],
        { stdio: ['pipe', 'pipe', 'pipe'] }
      );
      this.proc = proc;
      this.buffer = '';

      let settledReady = false;

      proc.stdout.setEncoding('utf8');
      proc.stdout.on('data', (chunk) => {
        this.buffer += chunk;
        let idx;
        while ((idx = this.buffer.indexOf('\n')) >= 0) {
          const line = this.buffer.slice(0, idx).trim();
          this.buffer = this.buffer.slice(idx + 1);
          if (!line) continue;

          try {
            const msg = JSON.parse(line);
            if (msg.ready && !settledReady) {
              settledReady = true;
              resolve();
              continue;
            }
            if (msg.id && this.pending.has(msg.id)) {
              const { resolve: resFn, timer } = this.pending.get(msg.id);
              clearTimeout(timer);
              this.pending.delete(msg.id);
              resFn(msg.result);
            }
          } catch (_) {
            // ignore non-json noise
          }
        }
      });

      proc.stderr.setEncoding('utf8');
      proc.stderr.on('data', () => {});

      proc.on('exit', () => {
        this.proc = null;
        this.readyPromise = null;
        for (const [, { resolve: resFn, timer }] of this.pending) {
          clearTimeout(timer);
          resFn({
            ok: false,
            error: 'SQL worker đã khởi động lại. Vui lòng thử lại.',
            messages: [],
            resultSets: [],
            rowsAffected: 0,
          });
        }
        this.pending.clear();
        if (!settledReady) {
          settledReady = true;
          reject(new Error('Không thể khởi động SQL worker.'));
        }
      });
    });

    return this.readyPromise;
  }

  async exec(database, sql, timeout = 6) {
    await this.ensureStarted();
    const id = ++this.reqId;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          try {
            if (this.proc) this.proc.kill();
          } catch (_) {}
          resolve({
            ok: false,
            error: `Câu lệnh vượt quá thời gian giới hạn (${timeout} giây).`,
            messages: [],
            resultSets: [],
            rowsAffected: 0,
          });
        }
      }, (timeout + 6) * 1000);

      this.pending.set(id, { resolve, timer });
      const payload = JSON.stringify({ id, database, sql, timeout }) + '\n';
      this.proc.stdin.write(payload, 'utf8');
    });
  }
}

const worker = new PersistentSqlWorker();

let sandboxReady = false;
let currentSeedHash = null;
let isSandboxDirty = true;

function hashSeed(schemaSql, extraSeedSql) {
  return crypto
    .createHash('sha1')
    .update(schemaSql || '')
    .update('\n---EXTRA---\n')
    .update(extraSeedSql || '')
    .digest('hex');
}

async function ensureSandboxDb() {
  if (sandboxReady) return { ok: true };
  const sql = `
IF DB_ID(N'${SANDBOX_DB}') IS NULL
BEGIN
    CREATE DATABASE [${SANDBOX_DB}];
END
SELECT @@VERSION AS Version;
`;
  const res = await worker.exec('master', sql, 10);
  if (res.ok) {
    sandboxReady = true;
  }
  return res;
}

async function ensureSeeded(schemaSql, extraSeedSql = '', forceReset = false) {
  await ensureSandboxDb();
  const desiredHash = hashSeed(schemaSql, extraSeedSql);
  if (!forceReset && !isSandboxDirty && currentSeedHash === desiredHash) {
    return { ok: true, cached: true };
  }
  const combined = [
    RESET_SANDBOX_SQL,
    'GO',
    schemaSql,
    extraSeedSql ? `GO\n${extraSeedSql}` : '',
  ].join('\n');
  const res = await worker.exec(SANDBOX_DB, combined, 12);
  if (res.ok) {
    currentSeedHash = desiredHash;
    isSandboxDirty = false;
  } else {
    currentSeedHash = null;
    isSandboxDirty = true;
  }
  return res;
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

  const readOnly = isReadOnlySql(userSql);

  return withSandboxLock(async () => {
    // Fast path: if read-only and same seed & clean sandbox, skip reset completely!
    const seedRes = await ensureSeeded(schemaSql, extraSeedSql, !readOnly && isSandboxDirty);
    if (!seedRes.ok) {
      return {
        ok: false,
        error: `Lỗi khởi tạo sandbox: ${seedRes.error}`,
        messages: [],
        resultSets: [],
        rowsAffected: 0,
      };
    }

    if (!readOnly) {
      isSandboxDirty = true;
    }

    return worker.exec(SANDBOX_DB, userSql, 6);
  });
}

async function runSequenceInSandbox(schemaSql, steps, extraSeedSql = '', readOnlySequence = false) {
  return withSandboxLock(async () => {
    const seedRes = await ensureSeeded(schemaSql, extraSeedSql, !readOnlySequence);
    if (!seedRes.ok) {
      return { ok: false, error: `Lỗi khởi tạo sandbox: ${seedRes.error}`, results: [] };
    }
    if (!readOnlySequence) {
      isSandboxDirty = true;
    }
    const results = [];
    for (const stepSql of steps) {
      const r = await worker.exec(SANDBOX_DB, stepSql, 6);
      results.push(r);
    }
    return { ok: true, results };
  });
}

async function getHealth() {
  return withSandboxLock(async () => {
    const res = await ensureSandboxDb();
    let version = res.resultSets?.[0]?.rows?.[0]?.[0] || null;
    if (!version && res.ok) {
      const vRes = await worker.exec(SANDBOX_DB, 'SELECT @@VERSION AS Version;', 5);
      version = vRes.resultSets?.[0]?.rows?.[0]?.[0] || null;
    }
    return {
      ok: res.ok,
      engine: 'SQL Server (T-SQL) — Persistent Pool',
      instance: SERVER_INSTANCE,
      sandboxDb: SANDBOX_DB,
      version,
      error: res.error || null,
    };
  });
}

module.exports = {
  SERVER_INSTANCE,
  SANDBOX_DB,
  validateUserSql,
  isReadOnlySql,
  runUserSql,
  runSequenceInSandbox,
  getHealth,
};
