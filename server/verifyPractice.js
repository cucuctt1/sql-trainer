// Run with node server/verifyPractice.js against the local training SQL Server.
const assert = require('node:assert/strict');
const { getDatabaseById } = require('./contentLoader');
const { gradeSubmission } = require('./grader');
const { traceQueryExecution } = require('./visualizer');

async function verifyPractice() {
  const db = getDatabaseById('quanlytour');
  const division = db.questions.find(q => q.skills.includes('DIVISION'));
  const valid = await gradeSubmission(db, division,
    "SELECT 'HAVING' AS [GROUP BY]; /* HAVING */ -- GROUP BY\n" + division.referenceSql);
  assert.equal(valid.correct, true, valid.debugReason);
  for (const sql of [
    'SELECT MaTour FROM TOUR GROUP /* nested /* comment */ */ BY MaTour',
    'SELECT 1 WHERE EXISTS (SELECT COUNT(*) FROM TOUR HAVING COUNT(*) > 0)',
  ]) {
    const result = await gradeSubmission(db, division, sql);
    assert.equal(result.correct, false);
    assert.match(result.hints[0], /GROUP BY/);
  }

  const sample = { ...division, id: 'practice-check', skills: [], referenceSql: 'SELECT 1 AS n' };
  const duplicate = await gradeSubmission(db, sample, 'SELECT 1 UNION ALL SELECT 1');
  assert.match(duplicate.hints.join(' '), /lặp/);
  const mismatch = await gradeSubmission(db, sample, 'SELECT NULL');
  assert.match(mismatch.hints.join(' '), /Thiếu.*Thừa.*NULL/);

  const trace = await traceQueryExecution(db, `SELECT * FROM tour WHERE EXISTS (
    SELECT 1 FROM chitiet WHERE NOT EXISTS (
      SELECT 1 FROM diemdl JOIN tinhtp ON diemdl.mattp = tinhtp.mattp
      JOIN chitiet ON chitiet.maddl = diemdl.maddl
      WHERE mien != N'Miền Nam' AND chitiet.matour = tour.matour
    ) AND tour.matour = chitiet.matour)`);
  assert.ok(trace.ok, trace.error);
  const inner = trace.nodes.find(n => n.stage === 'NOT EXISTS');
  assert.equal(inner.rows.length, 5);
  assert.equal(inner.rows.filter(r => r[0] === 'FALSE').length, 2);
  assert.ok(inner.rows.every(r => (r[0] === 'TRUE') === (r[1] === 0)));
  assert.equal(trace.nodes.find(n => n.id === inner.targetNodeId).stage, 'WHERE');
  const filter = trace.nodes.find(n => n.id === 'step-where');
  assert.equal(filter.decisions.length, 5);
  assert.equal(filter.decisions.filter(r => r[0] === 'TRUE').length, 3);
  assert.equal(trace.nodes.at(-1).rowCount, 3);
  console.log('PASS division rules, duplicate and NULL feedback, nested row decisions');
}

verifyPractice().then(() => process.exit(0)).catch(error => {
  console.error(error);
  process.exit(1);
});
