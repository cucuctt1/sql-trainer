const fs = require('fs');
const path = require('path');

const DATABASES_DIR = path.join(__dirname, '..', 'content', 'databases');
const EXAMS_DIR = path.join(__dirname, '..', 'content', 'exams');

let dbCache = null;
let examCache = null;

function loadAllDatabases(forceReload = false) {
  if (dbCache && !forceReload) return dbCache;

  if (!fs.existsSync(DATABASES_DIR)) {
    dbCache = [];
    return dbCache;
  }

  const entries = fs.readdirSync(DATABASES_DIR, { withFileTypes: true });
  const dbs = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const dir = path.join(DATABASES_DIR, entry.name);
    const metaPath = path.join(dir, 'meta.json');
    const schemaPath = path.join(dir, 'schema.sql');
    const hiddenPath = path.join(dir, 'hidden.sql');

    if (!fs.existsSync(metaPath) || !fs.existsSync(schemaPath)) continue;

    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');
    const hiddenSql = fs.existsSync(hiddenPath) ? fs.readFileSync(hiddenPath, 'utf8') : '';

    dbs.push({
      ...meta,
      folder: entry.name,
      schemaSql,
      hiddenSql,
    });
  }

  dbs.sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
  dbCache = dbs;
  return dbCache;
}

function loadAllExams(forceReload = false) {
  if (examCache && !forceReload) return examCache;

  if (!fs.existsSync(EXAMS_DIR)) {
    examCache = [];
    return examCache;
  }

  const files = fs.readdirSync(EXAMS_DIR).filter((f) => f.endsWith('.json'));
  const exams = [];

  for (const file of files) {
    const raw = JSON.parse(fs.readFileSync(path.join(EXAMS_DIR, file), 'utf8'));
    const list = Array.isArray(raw) ? raw : [raw];
    for (const ex of list) {
      if (ex && ex.id && ex.dbId && Array.isArray(ex.questionIds)) {
        exams.push(ex);
      }
    }
  }

  exams.sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
  examCache = exams;
  return examCache;
}

function getDatabaseById(dbId) {
  return loadAllDatabases().find((d) => d.id === dbId) || null;
}

function getQuestionById(dbId, questionId) {
  const db = getDatabaseById(dbId);
  if (!db) return null;
  const question = (db.questions || []).find((q) => q.id === questionId) || null;
  return question ? { db, question } : null;
}

function getExamById(examId) {
  return loadAllExams().find((e) => e.id === examId) || null;
}

function sanitizeQuestionForClient(q) {
  return {
    id: q.id,
    title: q.title,
    difficulty: q.difficulty,
    type: q.type,
    skills: q.skills || [],
    prompt: q.prompt,
  };
}

function sanitizeDatabaseForClient(db) {
  return {
    id: db.id,
    order: db.order,
    name: db.name,
    shortName: db.shortName,
    description: db.description,
    tables: db.tables || [],
    questions: (db.questions || []).map(sanitizeQuestionForClient),
  };
}

function sanitizeExamMetaForClient(ex) {
  const db = getDatabaseById(ex.dbId);
  return {
    id: ex.id,
    order: ex.order,
    title: ex.title,
    dbId: ex.dbId,
    dbName: db ? db.name : ex.dbId,
    dbShortName: db ? db.shortName : ex.dbId,
    level: ex.level || 'Tiêu chuẩn',
    durationMinutes: ex.durationMinutes || 90,
    description: ex.description || '',
    questionCount: (ex.questionIds || []).length,
  };
}

module.exports = {
  loadAllDatabases,
  loadAllExams,
  getDatabaseById,
  getQuestionById,
  getExamById,
  sanitizeQuestionForClient,
  sanitizeDatabaseForClient,
  sanitizeExamMetaForClient,
};
