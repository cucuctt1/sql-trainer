import React, { useMemo, useState } from 'react';
import { CheckCircle2, XCircle, Circle, Search, Flame, X } from 'lucide-react';
import { DatabasePack, Difficulty, ProgressStore, Question } from '../types';
import { DIFFICULTY_META, DifficultyBadge, TypeBadge } from './badges';

interface Props {
  db: DatabasePack;
  activeQuestionId: string;
  progress: ProgressStore;
  onSelectQuestion: (q: Question) => void;
}

export const Sidebar: React.FC<Props> = ({
  db,
  activeQuestionId,
  progress,
  onSelectQuestion,
}) => {
  const [search, setSearch] = useState('');
  const [diffFilter, setDiffFilter] = useState<Difficulty | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unsolved' | 'solved' | 'review'>('all');

  const filtered = useMemo(() => {
    return [...db.questions]
      .sort(
        (a, b) =>
          (DIFFICULTY_META[a.difficulty]?.order || 9) -
          (DIFFICULTY_META[b.difficulty]?.order || 9)
      )
      .filter((q) => {
        if (diffFilter !== 'all' && q.difficulty !== diffFilter) return false;
        const p = progress.questions[q.id];
        if (statusFilter === 'solved' && p?.status !== 'solved') return false;
        if (statusFilter === 'unsolved' && p?.status === 'solved') return false;
        if (statusFilter === 'review' && !p?.needsReview) return false;
        if (search.trim()) {
          const s = search.toLowerCase();
          return (
            q.title.toLowerCase().includes(s) ||
            q.id.toLowerCase().includes(s) ||
            q.skills.some((k) => k.toLowerCase().includes(s))
          );
        }
        return true;
      });
  }, [db.questions, diffFilter, statusFilter, search, progress]);

  const solvedCount = db.questions.filter(
    (q) => progress.questions[q.id]?.status === 'solved'
  ).length;
  const pct = db.questions.length ? Math.round((solvedCount / db.questions.length) * 100) : 0;

  return (
    <aside className="flex flex-col h-full bg-slate-100/80 dark:bg-[#0E121B] border-r border-slate-200 dark:border-slate-800/80 overflow-hidden select-none">
      {/* Header & Progress Bar */}
      <div className="p-3.5 border-b border-slate-200 dark:border-slate-800/80 space-y-3">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-200 truncate">
              {db.shortName}
            </span>
            <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {solvedCount}/{db.questions.length} ({pct}%)
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-emerald-500 rounded-full transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm bài, mã câu, kỹ năng..."
            className="w-full pl-8 pr-7 py-1.5 text-xs rounded-lg bg-white dark:bg-[#141925] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 transition"
          />
          {search && (
            <button
              onClick={() => setSearch('')}
              aria-label="Xóa tìm kiếm"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Difficulty pills */}
        <div className="flex flex-wrap gap-1">
          {(['all', 'easy', 'medium', 'hard', 'boss'] as const).map((d) => (
            <button
              key={d}
              onClick={() => setDiffFilter(d)}
              className={`px-2 py-0.5 text-[11px] rounded-md font-medium border transition ${
                diffFilter === d
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                  : 'bg-white dark:bg-[#141925] text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {d === 'all' ? 'Tất cả' : DIFFICULTY_META[d].label}
            </button>
          ))}
        </div>

        {/* Status segmented filter */}
        <div className="grid grid-cols-4 gap-1 p-0.5 rounded-lg bg-slate-200/70 dark:bg-[#141925] text-[11px]">
          {(
            [
              ['all', 'Mọi'],
              ['unsolved', 'Chưa'],
              ['review', 'Ôn lại'],
              ['solved', 'Xong'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              onClick={() => setStatusFilter(val)}
              className={`py-1 rounded-md font-medium transition text-center ${
                statusFilter === val
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Question List */}
      <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
        {filtered.length === 0 ? (
          <div className="p-6 text-center space-y-2">
            <p className="text-xs text-slate-500">Không có bài tập nào khớp bộ lọc.</p>
            <button
              onClick={() => {
                setSearch('');
                setDiffFilter('all');
                setStatusFilter('all');
              }}
              className="text-xs font-medium text-indigo-500 hover:text-indigo-400"
            >
              Xóa bộ lọc
            </button>
          </div>
        ) : (
          filtered.map((q) => {
            const p = progress.questions[q.id];
            const isActive = q.id === activeQuestionId;
            return (
              <button
                key={q.id}
                onClick={() => onSelectQuestion(q)}
                className={`w-full text-left px-2.5 py-2 rounded-lg transition flex items-start gap-2.5 ${
                  isActive
                    ? 'bg-indigo-600/12 dark:bg-indigo-500/15 ring-1 ring-indigo-500/30'
                    : 'hover:bg-slate-200/60 dark:hover:bg-slate-800/50'
                }`}
              >
                <div className="mt-0.5 shrink-0">
                  {p?.status === 'solved' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
                  ) : p?.needsReview ? (
                    <Flame className="w-4 h-4 text-amber-500 dark:text-amber-400" />
                  ) : p?.status === 'wrong' ? (
                    <XCircle className="w-4 h-4 text-rose-500 dark:text-rose-400" />
                  ) : (
                    <Circle className="w-4 h-4 text-slate-300 dark:text-slate-700" />
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div
                    className={`text-xs font-medium leading-snug line-clamp-2 ${
                      isActive
                        ? 'text-indigo-700 dark:text-indigo-200 font-semibold'
                        : 'text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {q.title}
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <DifficultyBadge difficulty={q.difficulty} />
                    <TypeBadge type={q.type} />
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
};
