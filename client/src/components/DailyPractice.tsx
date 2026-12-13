import { DatabasePack, ProgressStore, Question } from '../types';

type Props = {
  databases: DatabasePack[];
  progress: ProgressStore;
  onJumpToQuestion: (dbId: string, question: Question) => void;
};

export function DailyPractice({ databases, progress, onJumpToQuestion }: Props) {
  const now = Date.now();
  const today = new Date().setHours(0, 0, 0, 0);
  const all = databases.flatMap(db => db.questions.map(q => ({ db, q, p: progress.questions[q.id] })));
  const missed = new Map<string, number>();
  for (const exam of progress.examHistory) {
    for (const id of exam.missed || []) {
      if (exam.date > (progress.questions[id]?.lastUpdated || 0))
        missed.set(id, Math.max(missed.get(id) || 0, exam.date));
    }
  }
  const weak = new Map<string, number>();
  for (const { q, p } of all) {
    if (!p?.needsReview && !missed.has(q.id)) continue;
    for (const skill of q.skills) weak.set(skill, (weak.get(skill) || 0) + 1);
  }
  const focus = [...weak].sort((a, b) => b[1] - a[1]).slice(0, 3);
  const completed = all.filter(({ p }) => p?.attempts && p.lastUpdated >= today).length;
  const plan = all.flatMap(({ db, q, p }) => {
    const due = p?.nextReview ?? ((p?.lastUpdated || 0) + 86400000);
    const exam = missed.has(q.id);
    if (!exam && !p?.needsReview && p?.attempts && due > now) return [];
    const related = focus.find(([skill]) => q.skills.includes(skill));
    const priority = exam ? 0 : p?.needsReview ? 1 : p?.attempts ? 2 : related ? 3 : 4;
    const reason = ['Sai trong đề thi', 'Cần làm lại', 'Đến hạn ôn', 'Củng cố ' + related?.[0], 'Bài mới'][priority];
    return [{ db, q, priority, reason, due }];
  }).sort((a,b) => a.priority - b.priority || a.due - b.due || a.db.order - b.db.order);
  const scores = progress.examHistory.slice(0, 6).reverse();
  return <section className="rounded-xl bg-white dark:bg-[#111622] border border-slate-200 dark:border-slate-800 p-5 space-y-4 text-slate-800 dark:text-slate-100">
    <div className="flex flex-wrap justify-between items-center gap-2">
      <h2 className="font-semibold">Luyện tập hôm nay</h2>
      <span className="text-xs text-slate-500 dark:text-slate-400">{completed} bài đã thử · {plan.filter(item => item.priority < 3).length} bài cần ôn</span>
    </div>
    <div className="text-xs text-slate-600 dark:text-slate-300">
      {focus.length > 0 && <p className="mb-2">Chủ đề cần củng cố: {focus.map(([s,n]) => s + ' (' + n + ')').join(' · ')}</p>}
      Sau mỗi lần làm đúng, ôn lại sau 1, 3, 7, 14 rồi 30 ngày. Làm sai sẽ bắt đầu lại.
    </div>
    <div className="divide-y divide-slate-500/15">
      {plan.slice(0,5).map(({db,q,reason}) =>
        <button key={q.id} onClick={() => onJumpToQuestion(db.id,q)}
          className="flex w-full items-center text-left justify-between gap-4 py-3 hover:text-indigo-500">
          <span className="text-sm"><span className="text-xs text-slate-500 dark:text-slate-400 mr-2">{db.shortName}</span>{q.title}</span>
          <span className="text-xs text-indigo-600 dark:text-indigo-300 shrink-0">{reason} →</span>
        </button>)}
      {!plan.length && <p className="text-sm">Bạn đã hoàn thành các bài đến hạn.</p>}
    </div>
    {scores.length > 0 && <div className="text-xs flex flex-wrap gap-2 items-center">
      Điểm thi gần đây
      {scores.map(s => <span key={s.id} title={s.dbName} className="p-1.5 bg-indigo-500/10 rounded">
        {Math.round(100 * s.correctCount / Math.max(s.total, 1))}%
      </span>)}
    </div>}
  </section>;
}
