import React, { useState } from 'react';
import {
  BookOpen,
  Database,
  Table2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Check,
  Sparkles,
} from 'lucide-react';
import { JoinExplorer } from './JoinExplorer';
import { DatabasePack, Question, ResultSet } from '../types';
import { DifficultyBadge, TypeBadge } from './badges';

interface Props {
  db: DatabasePack;
  sql?: string;
  question: Question;
  questionIndex?: number;
  totalQuestions?: number;
  onPrev?: () => void;
  onNext?: () => void;
  onInsertToken?: (token: string) => void;
  previewTables: Record<string, ResultSet> | null;
  loadingPreview: boolean;
  onLoadPreview: () => void;
}

export const ProblemPane: React.FC<Props> = ({
  db, sql = '',
  question,
  questionIndex,
  totalQuestions,
  onPrev,
  onNext,
  onInsertToken,
  previewTables,
  loadingPreview,
  onLoadPreview,
}) => {
  const [tab, setTab] = useState<'problem' | 'schema' | 'data'>('problem');
  const [selectedTable, setSelectedTable] = useState<string>(db.tables[0]?.name || '');
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  const activeTableName =
    selectedTable && db.tables.some((t) => t.name === selectedTable)
      ? selectedTable
      : db.tables[0]?.name || '';

  const handleOpenData = () => {
    setTab('data');
    if (!previewTables && !loadingPreview) {
      onLoadPreview();
    }
  };

  const handleTokenClick = (rawCol: string) => {
    const clean = rawCol.replace(/\s*\([^)]*\)/g, '').trim();
    if (onInsertToken) {
      onInsertToken(clean);
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(clean).catch(() => {});
    }
    setCopiedToken(clean);
    setTimeout(() => setCopiedToken((prev) => (prev === clean ? null : prev)), 900);
  };

  return (
    <div className="flex flex-col h-full bg-white dark:bg-[#111622] overflow-hidden">
      {/* Tabs + Prev/Next */}
      <div className="flex items-center justify-between px-3 bg-slate-50 dark:bg-[#0E121B] border-b border-slate-200 dark:border-slate-800/80 text-xs shrink-0">
        <div className="flex items-center gap-1 pt-1.5">
          <button
            onClick={() => setTab('problem')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 font-medium border-b-2 transition ${
              tab === 'problem'
                ? 'border-indigo-500 text-indigo-600 dark:text-indigo-300'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            Đề bài
          </button>
          <button
            onClick={() => setTab('schema')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 font-medium border-b-2 transition ${
              tab === 'schema'
                ? 'border-indigo-500 text-indigo-600 dark:text-indigo-300'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            Lược đồ
            <span className="text-[10px] font-mono text-slate-400 tabular-nums">
              ({db.tables.length})
            </span>
          </button>
          <button
            onClick={handleOpenData}
            className={`inline-flex items-center gap-1.5 px-3 py-2 font-medium border-b-2 transition ${
              tab === 'data'
                ? 'border-indigo-500 text-indigo-600 dark:text-indigo-300'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Table2 className="w-3.5 h-3.5" />
            Dữ liệu mẫu
          </button>
        </div>

        {(onPrev || onNext) && (
          <div className="flex items-center gap-1 py-1">
            {questionIndex !== undefined && totalQuestions !== undefined && (
              <span className="text-[11px] font-mono text-slate-400 mr-1 tabular-nums">
                {questionIndex + 1}/{totalQuestions}
              </span>
            )}
            <button
              onClick={onPrev}
              disabled={!onPrev}
              title="Câu trước"
              className="p-1 rounded-md text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-30 transition"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={onNext}
              disabled={!onNext}
              title="Câu tiếp theo"
              className="p-1 rounded-md text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-30 transition"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-5">
        {tab === 'problem' && (
          <div className="space-y-5 max-w-[68ch]">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <DifficultyBadge difficulty={question.difficulty} />
                <TypeBadge type={question.type} />
                <span className="text-[11px] font-mono text-slate-400">#{question.id}</span>
              </div>
              <h2 className="text-lg font-bold tracking-[-0.015em] text-slate-900 dark:text-slate-50 leading-snug">
                {question.title}
              </h2>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#161C2C] border border-slate-200/80 dark:border-slate-800 text-[14px] text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line">
              {question.prompt}
            </div>

            {question.skills.includes('DIVISION') && (
              <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                Phép chia · Không dùng GROUP BY hoặc HAVING, kể cả trong truy vấn con.
              </p>
            )}
            {/* Skill tags */}
            <div className="flex flex-wrap items-center gap-1.5">
              {question.skills.map((s) => (
                <span
                  key={s}
                  className="px-2 py-0.5 text-[11px] font-mono font-medium rounded-md bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 border border-indigo-500/20"
                >
                  {s}
                </span>
              ))}
            </div>

            {/* Interactive Quick Schema Reference */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800/80 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  Lược đồ nhanh — {db.shortName}
                </span>
                <span className="text-[11px] text-slate-400 inline-flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-indigo-400" />
                  Nhấn tên bảng/cột để chèn vào SQL
                </span>
              </div>
              <div className="space-y-2">
                {db.tables.map((t) => (
                  <div
                    key={t.name}
                    className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#0E121B] border border-slate-200/70 dark:border-slate-800/80 space-y-1.5"
                  >
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleTokenClick(t.name)}
                        className="font-mono text-xs font-bold text-sky-600 dark:text-sky-400 hover:underline inline-flex items-center gap-1"
                        title="Chèn tên bảng vào trình soạn thảo"
                      >
                        {t.name}
                        {copiedToken === t.name && (
                          <Check className="w-3 h-3 text-emerald-500" />
                        )}
                      </button>
                      <span className="text-[11px] text-slate-400 truncate">{t.note}</span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {t.columns.map((c) => {
                        const clean = c.replace(/\s*\([^)]*\)/g, '').trim();
                        const isPk = c.includes('PK');
                        const isFk = c.includes('FK');
                        return (
                          <button
                            key={c}
                            onClick={() => handleTokenClick(c)}
                            title={`Chèn ${clean} vào SQL`}
                            className={`px-1.5 py-0.5 rounded font-mono text-[11px] border transition inline-flex items-center gap-1 ${
                              copiedToken === clean
                                ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 border-emerald-500/40'
                                : isPk
                                ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25 hover:bg-amber-500/20'
                                : isFk
                                ? 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25 hover:bg-sky-500/20'
                                : 'bg-white dark:bg-[#161C2C] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700/80 hover:border-indigo-400'
                            }`}
                          >
                            {c}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'schema' && (
          <div className="space-y-4">
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed max-w-[65ch]">
              {db.description}
            </p>
            <JoinExplorer key={db.id} db={db} insert={onInsertToken} />
            <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-slate-50/50 dark:bg-[#0E121B]">
              {db.tables.map((t) => (
                <div key={t.name} className="p-3.5 space-y-2">
                  <div className="flex gap-2 items-center text-xs">
                    {sql.toUpperCase().split(/\W+/).includes(t.name.toUpperCase()) &&
                      <span className="text-emerald-600 dark:text-emerald-300">Đang dùng trong SQL</span>}
                    <button className="ml-auto text-indigo-600 dark:text-indigo-300 hover:underline"
                      onClick={() => { setSelectedTable(t.name); handleOpenData(); }}>Xem dữ liệu {t.name}</button>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <button
                      onClick={() => handleTokenClick(t.name)}
                      className="font-mono text-sm font-bold text-sky-600 dark:text-sky-400 hover:underline inline-flex items-center gap-1.5"
                    >
                      {t.name}
                      {copiedToken === t.name ? (
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="w-3 h-3 opacity-40" />
                      )}
                    </button>
                    <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                      {t.columns.length} cột
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t.note}</p>
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {t.columns.map((c) => {
                      const clean = c.replace(/\s*\([^)]*\)/g, '').trim();
                      return (
                        <button
                          key={c}
                          onClick={() => handleTokenClick(c)}
                          className={`px-2 py-0.5 rounded-md font-mono text-[11px] border transition ${
                            copiedToken === clean
                              ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 border-emerald-500/40'
                              : c.includes('PK')
                              ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25'
                              : c.includes('FK')
                              ? 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25'
                              : 'bg-white dark:bg-[#161C2C] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700/80 hover:border-indigo-400'
                          }`}
                        >
                          {c}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'data' && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {db.tables.map((t) => (
                <button
                  key={t.name}
                  onClick={() => setSelectedTable(t.name)}
                  className={`px-2.5 py-1 rounded-md text-xs font-mono font-semibold border transition ${
                    activeTableName === t.name
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                      : 'bg-slate-100 dark:bg-[#161C2C] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-indigo-400'
                  }`}
                >
                  {t.name}
                </button>
              ))}
            </div>

            {loadingPreview ? (
              <div className="space-y-2 py-2">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div
                    key={i}
                    className="h-7 rounded-md bg-slate-200/70 dark:bg-slate-800/70 animate-pulse"
                  />
                ))}
              </div>
            ) : previewTables && previewTables[activeTableName] ? (
              <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                  <thead>
                    <tr className="bg-slate-100 dark:bg-[#0E121B] text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                      {previewTables[activeTableName].columns.map((c, idx) => (
                        <th key={idx} className="px-3 py-2 whitespace-nowrap font-semibold">
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/60">
                    {previewTables[activeTableName].rows.map((row, rIdx) => (
                      <tr
                        key={rIdx}
                        className="hover:bg-slate-50 dark:hover:bg-[#161C2C]/80 transition-colors"
                      >
                        {row.map((cell, cIdx) => (
                          <td
                            key={cIdx}
                            className="px-3 py-1.5 whitespace-nowrap text-slate-800 dark:text-slate-200"
                          >
                            {cell === null ? (
                              <span className="italic text-slate-400 dark:text-slate-500">NULL</span>
                            ) : (
                              String(cell)
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="text-xs text-slate-500 py-6 text-center">
                Chưa có dữ liệu xem trước.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
