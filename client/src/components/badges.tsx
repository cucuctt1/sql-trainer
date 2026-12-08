import React from 'react';
import { Difficulty, QuestionType } from '../types';

export const DIFFICULTY_META: Record<
  Difficulty,
  { label: string; badgeClass: string; order: number }
> = {
  easy: {
    label: 'Dễ',
    badgeClass:
      'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
    order: 1,
  },
  medium: {
    label: 'Trung bình',
    badgeClass:
      'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25',
    order: 2,
  },
  hard: {
    label: 'Khó',
    badgeClass:
      'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25',
    order: 3,
  },
  boss: {
    label: 'Boss',
    badgeClass:
      'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30',
    order: 4,
  },
};

export const TYPE_LABEL: Record<QuestionType, string> = {
  select: 'SELECT',
  dml: 'DML',
  ddl: 'DDL',
  trigger: 'TRIGGER',
};

export const DifficultyBadge: React.FC<{ difficulty: Difficulty }> = ({ difficulty }) => {
  const m = DIFFICULTY_META[difficulty] || DIFFICULTY_META.easy;
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded-md border ${m.badgeClass}`}
    >
      {m.label}
    </span>
  );
};

export const TypeBadge: React.FC<{ type: QuestionType }> = ({ type }) => (
  <span className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded bg-slate-200/80 dark:bg-slate-800/90 text-slate-700 dark:text-slate-300 border border-slate-300/70 dark:border-slate-700/80">
    {TYPE_LABEL[type] || type.toUpperCase()}
  </span>
);
