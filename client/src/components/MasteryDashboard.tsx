import React, { useMemo } from 'react';
import {
  Flame,
  Target,
  ArrowRight,
  RotateCcw,
  CheckCircle2,
  Database,
  Clock,
} from 'lucide-react';
import { DatabasePack, ProgressStore, Question } from '../types';
import { DifficultyBadge, TypeBadge } from './badges';

import { DailyPractice } from './DailyPractice';

interface Props {
  databases: DatabasePack[];
  progress: ProgressStore;
  onJumpToQuestion: (dbId: string, q: Question) => void;
  onResetProgress: () => void;
}

export const MasteryDashboard: React.FC<Props> = ({
  databases,
  progress,
  onJumpToQuestion,
  onResetProgress,
}) => {
  const { totalQuestions, solvedTotal, skillStats, reviewQueue, dbStats } = useMemo(() => {
    let total = 0;
    let solved = 0;
    const skillsMap = new Map<
      string,
      { skill: string; total: number; solved: number; wrongAttempts: number }
    >();
    const queue: { db: DatabasePack; q: Question; wrongCount: number; lastUpdated: number }[] = [];
    const perDb: { db: DatabasePack; total: number; solved: number; firstUnsolved: Question | null }[] = [];

    for (const db of databases) {
      let dbSolved = 0;
      let firstUnsolved: Question | null = null;
      for (const q of db.questions) {
        total++;
        const p = progress.questions[q.id];
        const isSolved = p?.status === 'solved';
        if (isSolved) {
          solved++;
          dbSolved++;
        } else if (!firstUnsolved) {
          firstUnsolved = q;
        }
        if (p?.needsReview) {
          queue.push({
            db,
            q,
            wrongCount: p.wrongCount || 1,
            lastUpdated: p.lastUpdated || 0,
          });
        }
        for (const s of q.skills) {
          const cur = skillsMap.get(s) || { skill: s, total: 0, solved: 0, wrongAttempts: 0 };
          cur.total++;
          if (isSolved) cur.solved++;
          if (p?.wrongCount) cur.wrongAttempts += p.wrongCount;
          skillsMap.set(s, cur);
        }
      }
      perDb.push({
        db,
        total: db.questions.length,
        solved: dbSolved,
        firstUnsolved: firstUnsolved || db.questions[0] || null,
      });
    }

    const skillsArr = Array.from(skillsMap.values()).sort((a, b) => {
      const rateA = a.total ? a.solved / a.total : 0;
      const rateB = b.total ? b.solved / b.total : 0;
      return rateA - rateB;
    });

    queue.sort((a, b) => b.wrongCount - a.wrongCount || b.lastUpdated - a.lastUpdated);

    return {
      totalQuestions: total,
      solvedTotal: solved,
      skillStats: skillsArr,
      reviewQueue: queue,
      dbStats: perDb,
    };
  }, [databases, progress]);

  const overallPct = totalQuestions > 0 ? Math.round((solvedTotal / totalQuestions) * 100) : 0;

  return (
    <div className="h-full overflow-y-auto bg-slate-50 dark:bg-[#0B0E14] px-6 py-7">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Header Row */}
        <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800/80">
          <div className="space-y-1">
            <h1 className="text-xl font-bold tracking-[-0.02em] text-slate-900 dark:text-slate-50">
              Ma trận Kỹ năng & Hàng đợi Ôn tập
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Theo dõi tỷ lệ thành thạo từng dạng bài trên {databases.length} cơ sở dữ liệu ({totalQuestions} câu hỏi).
            </p>
          </div>

          <div className="flex items-center gap-6">
            <div className="flex items-center gap-5 text-xs tabular-nums">
              <div>
                <div className="text-slate-400">Thành thạo</div>
                <div className="text-base font-bold text-slate-900 dark:text-slate-50">
                  {solvedTotal}/{totalQuestions}{' '}
                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                    ({overallPct}%)
                  </span>
                </div>
              </div>
              <div className="h-7 w-px bg-slate-200 dark:bg-slate-800" />
              <div>
                <div className="text-slate-400">Cần ôn lại</div>
                <div className="text-base font-bold text-amber-600 dark:text-amber-400">
                  {reviewQueue.length} câu
                </div>
              </div>
              <div className="h-7 w-px bg-slate-200 dark:bg-slate-800" />
              <div>
                <div className="text-slate-400">Đề đã thi</div>
                <div className="text-base font-bold text-indigo-600 dark:text-indigo-400">
                  {progress.examHistory.length}
                </div>
              </div>
            </div>

            <button
              onClick={() => {
                if (window.confirm('Xóa toàn bộ tiến độ luyện tập và lịch sử thi thử?')) {
                  onResetProgress();
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white dark:bg-[#111622] hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-500 hover:text-rose-600 dark:hover:text-rose-300 border border-slate-200 dark:border-slate-800 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Đặt lại
            </button>
          </div>
        </div>

        <DailyPractice databases={databases} progress={progress} onJumpToQuestion={onJumpToQuestion} />
        {/* Database Progress Table */}
        <section className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-200">
            <Database className="w-4 h-4 text-sky-500" />
            <h2>Tiến độ theo Cơ sở dữ liệu</h2>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111622] overflow-hidden divide-y divide-slate-200/80 dark:divide-slate-800/80">
            {dbStats.map(({ db, total, solved, firstUnsolved }) => {
              const pct = total > 0 ? Math.round((solved / total) * 100) : 0;
              return (
                <div
                  key={db.id}
                  className="px-4 py-3 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-[#161C2C]/60 transition"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {db.name}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400">{db.shortName}</span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                      {db.description}
                    </p>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <div className="w-36 space-y-1">
                      <div className="flex justify-between text-[11px] font-mono tabular-nums">
                        <span className="text-slate-500 dark:text-slate-400">
                          {solved}/{total} câu
                        </span>
                        <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                          {pct}%
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 rounded-full transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                    {firstUnsolved && (
                      <button
                        onClick={() => onJumpToQuestion(db.id, firstUnsolved)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-indigo-600 dark:text-indigo-300 bg-indigo-500/10 hover:bg-indigo-500/20 transition"
                      >
                        Luyện tiếp
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Two-column: Skill Matrix + Weak-Spot Review Queue */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Skill Mastery Matrix */}
          <section className="lg:col-span-6 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-200">
              <Target className="w-4 h-4 text-indigo-500" />
              <h2>Ma trận Kỹ năng (yếu nhất xếp trên)</h2>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111622] p-4 space-y-3.5">
              {skillStats.map((s) => {
                const pct = s.total > 0 ? Math.round((s.solved / s.total) * 100) : 0;
                const barColor =
                  pct >= 80
                    ? 'bg-emerald-500'
                    : pct >= 40
                    ? 'bg-amber-500'
                    : 'bg-rose-500';
                return (
                  <div key={s.skill} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs tabular-nums">
                      <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                        {s.skill}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {s.solved}/{s.total} ({pct}%)
                        {s.wrongAttempts > 0 && (
                          <span className="ml-2 text-rose-500 dark:text-rose-400">
                            • {s.wrongAttempts} sai
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full ${barColor} rounded-full transition-all`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Weak-Spot Review Queue & Exam History */}
          <section className="lg:col-span-6 space-y-6">
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-200">
                <Flame className="w-4 h-4 text-amber-500" />
                <h2>Hàng đợi Ôn tập Điểm yếu</h2>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111622] overflow-hidden">
                {reviewQueue.length === 0 ? (
                  <div className="p-8 text-center space-y-2">
                    <CheckCircle2 className="w-7 h-7 text-emerald-500/60 mx-auto" />
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                      Chưa có câu nào bị đánh dấu sai. Bất kỳ câu nào nộp sai sẽ tự động vào danh sách này để bạn luyện lại cho đến khi làm đúng.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80 max-h-[380px] overflow-y-auto">
                    {reviewQueue.map(({ db, q, wrongCount }) => (
                      <div
                        key={q.id}
                        className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-[#161C2C]/70 transition"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-sky-600 dark:text-sky-300">
                              {db.shortName}
                            </span>
                            <DifficultyBadge difficulty={q.difficulty} />
                            <TypeBadge type={q.type} />
                            <span className="text-[11px] font-mono text-rose-500 dark:text-rose-400 tabular-nums">
                              Sai {wrongCount}×
                            </span>
                          </div>
                          <div className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                            {q.title}
                          </div>
                        </div>
                        <button
                          onClick={() => onJumpToQuestion(db.id, q)}
                          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 transition"
                        >
                          Luyện lại
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Exam History */}
            {progress.examHistory.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-200">
                  <Clock className="w-4 h-4 text-indigo-500" />
                  <h2>Lịch sử Thi thử gần đây</h2>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111622] divide-y divide-slate-200/80 dark:divide-slate-800/80 max-h-56 overflow-y-auto">
                  {progress.examHistory.map((h) => (
                    <div
                      key={h.id}
                      className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs tabular-nums"
                    >
                      <span className="text-slate-700 dark:text-slate-200 font-medium truncate">
                        {h.examTitle || h.dbName}
                      </span>
                      <div className="flex items-center gap-3 font-mono shrink-0">
                        <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                          {h.correctCount}/{h.total}
                        </span>
                        <span className="text-slate-400">
                          {Math.floor(h.timeSpentSeconds / 60)}p {h.timeSpentSeconds % 60}s
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
