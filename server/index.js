const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const {
  loadAllDatabases,
  loadAllExams,
  getDatabaseById,
  getQuestionById,
  getExamById,
  sanitizeQuestionForClient,
  sanitizeDatabaseForClient,
  sanitizeExamMetaForClient,
} = require('./contentLoader');
const { getHealth, runUserSql, runSequenceInSandbox } = require('./db/mssqlRunner');
const { gradeSubmission, clearGraderCache } = require('./grader');
const { analyzeOptimization } = require('./optimizer');
const { traceQueryExecution } = require('./visualizer');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json({ limit: '1mb' }));

// Health check
app.get('/api/health', async (req, res) => {
  const health = await getHealth();
  res.json(health);
});

// List all databases & sanitized questions
app.get('/api/databases', (req, res) => {
  const dbs = loadAllDatabases().map(sanitizeDatabaseForClient);
  res.json({ databases: dbs });
});

// Reload content packs & exam bank dynamically (for scaling up DBs/questions/exams without restart)
app.post('/api/reload', (req, res) => {
  clearGraderCache();
  const dbs = loadAllDatabases(true).map(sanitizeDatabaseForClient);
  const exams = loadAllExams(true).map(sanitizeExamMetaForClient);
  res.json({ ok: true, count: dbs.length, examCount: exams.length, databases: dbs, exams });
});

// List curated exam bank
app.get('/api/exams', (req, res) => {
  const exams = loadAllExams().map(sanitizeExamMetaForClient);
  res.json({ exams });
});

// Start a curated exam from the Exam Bank
app.post('/api/exams/:examId/start', (req, res) => {
  const ex = getExamById(req.params.examId);
  if (!ex) return res.status(404).json({ error: 'Không tìm thấy đề thi.' });
  const db = getDatabaseById(ex.dbId);
  if (!db) return res.status(404).json({ error: 'Không tìm thấy cơ sở dữ liệu của đề thi.' });

  const qMap = new Map((db.questions || []).map((q) => [q.id, q]));
  const questions = ex.questionIds
    .map((id) => qMap.get(id))
    .filter(Boolean)
    .map(sanitizeQuestionForClient);

  res.json({
    examId: ex.id,
    examTitle: ex.title,
    dbId: db.id,
    dbName: db.name,
    durationMinutes: ex.durationMinutes || 90,
    questions,
  });
});

// Live preview of all tables in a database
app.get('/api/databases/:dbId/preview', async (req, res) => {
  const db = getDatabaseById(req.params.dbId);
  if (!db) return res.status(404).json({ error: 'Không tìm thấy cơ sở dữ liệu.' });

  const tableNames = (db.tables || []).map((t) => t.name);
  const queries = tableNames.map((t) => `SELECT * FROM [${t}];`);
  const seq = await runSequenceInSandbox(db.schemaSql, queries, '', true);
  if (!seq.ok) {
    return res.status(500).json({ error: seq.error || 'Lỗi tải dữ liệu mẫu.' });
  }

  const tables = {};
  tableNames.forEach((name, idx) => {
    const rs = seq.results[idx]?.resultSets?.[0] || { columns: [], rows: [] };
    tables[name] = rs;
  });

  res.json({ dbId: db.id, tables });
});

// Safe SQL Execute (Run mode — returns output, messages, errors)
app.post('/api/run', async (req, res) => {
  const { dbId, sql } = req.body || {};
  const db = getDatabaseById(dbId);
  if (!db) return res.status(404).json({ ok: false, error: 'Không tìm thấy cơ sở dữ liệu.' });

  const t0 = Date.now();
  const result = await runUserSql(db.schemaSql, sql || '');
  res.json({
    ...result,
    durationMs: Date.now() - t0,
  });
});

// Sequential Execution Graph Visualizer (steps + action branches with holding data)
app.post('/api/visualize', async (req, res) => {
  const { dbId, sql } = req.body || {};
  const db = getDatabaseById(dbId);
  if (!db) return res.status(404).json({ ok: false, error: 'Không tìm thấy cơ sở dữ liệu.' });

  const trace = await traceQueryExecution(db, sql || '');
  res.json(trace);
});

// Strict Submit (WRONG returns ONLY { verdict: 'wrong' }; CORRECT also returns optional optimization coach / cheering message)
app.post('/api/submit', async (req, res) => {
  const { dbId, questionId, sql } = req.body || {};
  const found = getQuestionById(dbId, questionId);
  if (!found) {
    return res.status(404).json({ verdict: 'wrong' });
  }

  const t0 = Date.now();
  const { correct } = await gradeSubmission(found.db, found.question, sql || '');
  if (!correct) {
    return res.json({ verdict: 'wrong', durationMs: Date.now() - t0 });
  }

  const optimization = analyzeOptimization(sql || '', found.question);
  res.json({
    verdict: 'correct',
    durationMs: Date.now() - t0,
    optimization,
  });
});

// Generate a balanced timed mock exam (mirrors midterm structure: 1 UPDATE + 1 DELETE + 1 DDL + 1 TRIGGER + 5 SELECTs)
function pickRandom(arr, count) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, count);
}

app.post('/api/exam/generate', (req, res) => {
  const { dbId } = req.body || {};
  const db = getDatabaseById(dbId);
  if (!db) return res.status(404).json({ error: 'Không tìm thấy cơ sở dữ liệu.' });

  const qs = db.questions || [];
  const updates = qs.filter((q) => q.type === 'dml' && (q.skills || []).includes('UPDATE'));
  const deletes = qs.filter((q) => q.type === 'dml' && (q.skills || []).includes('DELETE'));
  const ddls = qs.filter((q) => q.type === 'ddl');
  const triggers = qs.filter((q) => q.type === 'trigger');
  const easySelects = qs.filter((q) => q.type === 'select' && q.difficulty === 'easy');
  const medSelects = qs.filter((q) => q.type === 'select' && q.difficulty === 'medium');
  const hardSelects = qs.filter((q) => q.type === 'select' && q.difficulty === 'hard');

  const picked = [
    ...pickRandom(updates, 1),
    ...pickRandom(deletes, 1),
    ...pickRandom(ddls, 1),
    ...pickRandom(triggers, 1),
    ...pickRandom(easySelects, 1),
    ...pickRandom(medSelects, 2),
    ...pickRandom(hardSelects, 2),
  ];

  // Sanitize before sending
  const examQuestions = picked.map((q) => ({
    id: q.id,
    title: q.title,
    difficulty: q.difficulty,
    type: q.type,
    skills: q.skills || [],
    prompt: q.prompt,
  }));

  res.json({
    dbId: db.id,
    dbName: db.name,
    durationMinutes: 90,
    questions: examQuestions,
  });
});

// Grade full mock exam strictly (only correct / wrong per question)
app.post('/api/exam/grade', async (req, res) => {
  const { dbId, answers } = req.body || {};
  const db = getDatabaseById(dbId);
  if (!db || !Array.isArray(answers)) {
    return res.status(400).json({ error: 'Dữ liệu nộp bài không hợp lệ.' });
  }

  const results = [];
  let correctCount = 0;

  for (const item of answers) {
    const q = (db.questions || []).find((x) => x.id === item.questionId);
    if (!q) {
      results.push({ questionId: item.questionId, verdict: 'wrong' });
      continue;
    }
    const { correct } = await gradeSubmission(db, q, item.sql || '');
    if (correct) correctCount++;
    results.push({ questionId: q.id, verdict: correct ? 'correct' : 'wrong' });
  }

  res.json({
    dbId: db.id,
    total: answers.length,
    correctCount,
    results,
  });
});

// Serve production frontend if built
const clientDist = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`SQL Mastery Trainer API running at http://localhost:${PORT}`);
});
