const { loadAllDatabases, loadAllExams, getDatabaseById } = require('./contentLoader');
const { gradeSubmission } = require('./grader');

async function main() {
  const dbs = loadAllDatabases(true);
  const exams = loadAllExams(true);
  let total = 0;
  let passed = 0;
  const failures = [];

  for (const db of dbs) {
    console.log(`\n=== Checking DB: ${db.id} (${db.questions.length} questions) ===`);
    for (const q of db.questions) {
      total++;
      const res = await gradeSubmission(db, q, q.referenceSql);
      if (res.correct) {
        passed++;
        process.stdout.write('.');
      } else {
        process.stdout.write('F');
        failures.push({ db: db.id, id: q.id, title: q.title, reason: res.debugReason });
      }
    }
    console.log('');
  }

  // Verify exam bank integrity
  console.log(`\n=== Checking Exam Bank (${exams.length} curated exams) ===`);
  let examOk = 0;
  for (const ex of exams) {
    const db = getDatabaseById(ex.dbId);
    if (!db) {
      failures.push({ db: ex.dbId, id: ex.id, title: ex.title, reason: 'Missing DB' });
      continue;
    }
    const qIds = new Set(db.questions.map((q) => q.id));
    const missing = ex.questionIds.filter((id) => !qIds.has(id));
    if (missing.length > 0) {
      failures.push({
        db: ex.dbId,
        id: ex.id,
        title: ex.title,
        reason: `Missing questionIds: ${missing.join(', ')}`,
      });
    } else {
      examOk++;
    }
  }
  console.log(`EXAMS: ${examOk}/${exams.length} curated exams valid.`);
  console.log(`SUMMARY: ${passed}/${total} reference solutions passed.`);

  if (failures.length > 0) {
    console.log('FAILURES:');
    for (const f of failures) {
      console.log(` - [${f.db}] ${f.id} (${f.title}): ${f.reason}`);
    }
    process.exit(1);
  }
}

main().then(() => process.exit(0)).catch((err) => {
  console.error(err);
  process.exit(1);
});
