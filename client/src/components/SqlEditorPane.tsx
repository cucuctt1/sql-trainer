import React, { useEffect, useRef, useState } from 'react';
import Editor, { OnMount } from '@monaco-editor/react';
import {
  Play,
  Send,
  RotateCcw,
  CheckCircle2,
  XCircle,
  Terminal,
  Table2,
  AlertTriangle,
  Loader2,
  ArrowRight,
  Minus,
  Plus,
} from 'lucide-react';
import { RunResponse } from '../types';

interface Props {
  sql: string;
  onChange: (val: string) => void;
  onRun: () => void;
  onSubmit?: () => void;
  onReset: () => void;
  onNextQuestion?: () => void;
  insertRequest?: { token: string; seq: number } | null;
  theme?: 'dark' | 'light';
  running: boolean;
  submitting: boolean;
  runResult: RunResponse | null;
  verdict: 'correct' | 'wrong' | null;
  submitLabel?: string;
  hideSubmit?: boolean;
}

export const SqlEditorPane: React.FC<Props> = ({
  sql,
  onChange,
  onRun,
  onSubmit,
  onReset,
  onNextQuestion,
  insertRequest,
  theme = 'dark',
  running,
  submitting,
  runResult,
  verdict,
  submitLabel = 'Nộp bài',
  hideSubmit = false,
}) => {
  const onRunRef = useRef(onRun);
  const onSubmitRef = useRef(onSubmit);
  const editorRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [fontSize, setFontSize] = useState(14);
  const [outputPct, setOutputPct] = useState(40);
  const [isDraggingY, setIsDraggingY] = useState(false);

  onRunRef.current = onRun;
  onSubmitRef.current = onSubmit;

  const handleEditorMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
      onRunRef.current();
    });
    editor.addCommand(
      monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.Enter,
      () => {
        if (onSubmitRef.current) onSubmitRef.current();
      }
    );
  };

  // Support click-to-insert from ProblemPane
  useEffect(() => {
    if (!insertRequest || !insertRequest.token) return;
    const editor = editorRef.current;
    if (editor) {
      const sel = editor.getSelection();
      const text = insertRequest.token;
      editor.executeEdits('schema-insert', [
        {
          range: sel,
          text,
          forceMoveMarkers: true,
        },
      ]);
      editor.focus();
    } else {
      onChange(sql ? `${sql} ${insertRequest.token}` : insertRequest.token);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [insertRequest?.seq]);

  // Vertical split drag between editor & output
  useEffect(() => {
    if (!isDraggingY) return;
    const onMove = (e: MouseEvent) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const relY = e.clientY - rect.top;
      const pctFromBottom = ((rect.height - relY) / rect.height) * 100;
      setOutputPct(Math.max(20, Math.min(70, pctFromBottom)));
    };
    const onUp = () => setIsDraggingY(false);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [isDraggingY]);

  return (
    <div
      ref={containerRef}
      className="flex flex-col h-full bg-white dark:bg-[#0B0E14] overflow-hidden"
    >
      {/* Toolbar */}
      <div className="flex items-center justify-between px-3.5 py-2 bg-slate-50 dark:bg-[#0E121B] border-b border-slate-200 dark:border-slate-800/80 shrink-0 gap-2">
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <Terminal className="w-4 h-4 text-indigo-500 dark:text-indigo-400" />
          <span className="font-semibold text-slate-800 dark:text-slate-200">T-SQL</span>
          <div className="hidden sm:flex items-center gap-1 ml-2 pl-2 border-l border-slate-200 dark:border-slate-800">
            <button
              onClick={() => setFontSize((f) => Math.max(11, f - 1))}
              title="Giảm cỡ chữ"
              className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 transition"
            >
              <Minus className="w-3 h-3" />
            </button>
            <span className="font-mono text-[11px] w-5 text-center tabular-nums">{fontSize}</span>
            <button
              onClick={() => setFontSize((f) => Math.min(20, f + 1))}
              title="Tăng cỡ chữ"
              className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 transition"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onReset}
            disabled={running || submitting}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-white dark:bg-[#161C2C] hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700/80 disabled:opacity-50 transition"
            title="Xóa trắng trình soạn thảo"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Xóa</span>
          </button>
          <button
            onClick={onRun}
            disabled={running || submitting}
            title="Chạy thử trên sandbox (Ctrl+Enter)"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-800 dark:bg-sky-600 hover:bg-slate-700 dark:hover:bg-sky-500 text-white disabled:opacity-50 transition shadow-sm"
          >
            {running ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current" />
            )}
            Chạy thử
            <kbd className="hidden xl:inline text-[10px] font-mono opacity-75 ml-0.5">⌃↵</kbd>
          </button>
          {!hideSubmit && onSubmit && (
            <button
              onClick={onSubmit}
              disabled={running || submitting}
              title="Nộp bài chấm điểm (Ctrl+Shift+Enter)"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-50 transition shadow-sm"
            >
              {submitting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              {submitLabel}
            </button>
          )}
        </div>
      </div>

      {/* Strict Verdict Banner (ONLY Correct or Wrong) */}
      {verdict && (
        <div
          className={`animate-verdict flex items-center justify-between px-4 py-2.5 text-sm font-bold tracking-wide border-b shrink-0 ${
            verdict === 'correct'
              ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
              : 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/30'
          }`}
        >
          <div className="flex items-center gap-2">
            {verdict === 'correct' ? (
              <>
                <CheckCircle2 className="w-5 h-5 text-emerald-500 dark:text-emerald-400" />
                <span>CHÍNH XÁC (CORRECT)</span>
              </>
            ) : (
              <>
                <XCircle className="w-5 h-5 text-rose-500 dark:text-rose-400" />
                <span>CHƯA ĐÚNG (WRONG)</span>
              </>
            )}
          </div>
          {verdict === 'correct' && onNextQuestion && (
            <button
              onClick={onNextQuestion}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition"
            >
              Câu tiếp theo
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Editor Area */}
      <div className="flex-1 min-h-[140px] overflow-hidden">
        <Editor
          height="100%"
          defaultLanguage="sql"
          theme={theme === 'dark' ? 'vs-dark' : 'light'}
          value={sql}
          onChange={(v) => onChange(v || '')}
          onMount={handleEditorMount}
          options={{
            fontSize,
            lineHeight: Math.round(fontSize * 1.55),
            fontFamily: 'JetBrains Mono, Cascadia Code, Consolas, monospace',
            fontLigatures: true,
            minimap: { enabled: false },
            scrollBeyondLastLine: false,
            wordWrap: 'on',
            padding: { top: 14, bottom: 14 },
            tabSize: 4,
            smoothScrolling: true,
            cursorBlinking: 'smooth',
            automaticLayout: true,
          }}
        />
      </div>

      {/* Draggable Vertical Splitter */}
      <div
        onMouseDown={() => setIsDraggingY(true)}
        className="resizer-y bg-slate-200 dark:bg-slate-800/90 shrink-0"
        title="Kéo để thay đổi kích thước khung kết quả"
      />

      {/* Output Area */}
      <div
        style={{ height: `${outputPct}%` }}
        className="min-h-[130px] flex flex-col bg-slate-50/70 dark:bg-[#0B0E14] overflow-hidden shrink-0"
      >
        <div className="flex items-center justify-between px-4 py-2 bg-slate-100/90 dark:bg-[#0E121B] border-b border-slate-200 dark:border-slate-800/80 text-xs shrink-0">
          <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-semibold">
            <Table2 className="w-3.5 h-3.5 text-sky-500 dark:text-sky-400" />
            <span>Kết quả thực thi</span>
          </div>
          {runResult && (
            <div className="flex items-center gap-3 text-slate-500 dark:text-slate-400 font-mono text-[11px] tabular-nums">
              {runResult.ok && (
                <span>
                  {runResult.resultSets.length > 0
                    ? `${runResult.resultSets.reduce((acc, r) => acc + r.rows.length, 0)} dòng`
                    : `${runResult.rowsAffected} dòng ảnh hưởng`}
                </span>
              )}
              {runResult.durationMs !== undefined && <span>{runResult.durationMs} ms</span>}
            </div>
          )}
        </div>

        <div className="flex-1 overflow-auto p-3.5 text-xs font-mono">
          {running ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-6 rounded bg-slate-200/80 dark:bg-slate-800/70 animate-pulse"
                />
              ))}
            </div>
          ) : !runResult ? (
            <div className="h-full flex flex-col items-center justify-center text-center text-slate-400 dark:text-slate-500 font-sans space-y-1">
              <p className="text-xs">
                Nhấn <strong className="text-slate-600 dark:text-slate-300">Chạy thử</strong> (Ctrl+Enter) để xem dữ liệu trả về trên sandbox an toàn.
              </p>
              {!hideSubmit && (
                <p className="text-[11px]">
                  Nhấn <strong className="text-slate-600 dark:text-slate-300">Nộp bài</strong> (Ctrl+Shift+Enter) để chấm điểm Đúng / Sai.
                </p>
              )}
            </div>
          ) : !runResult.ok ? (
            <div className="p-3.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
              <div className="whitespace-pre-wrap break-words leading-relaxed">{runResult.error}</div>
            </div>
          ) : (
            <div className="space-y-4">
              {runResult.messages.length > 0 && (
                <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 space-y-1">
                  {runResult.messages.map((m, idx) => (
                    <div key={idx}>{m}</div>
                  ))}
                </div>
              )}

              {runResult.resultSets.length === 0 ? (
                <div className="text-slate-500 dark:text-slate-400 font-sans">
                  Thực thi thành công ({runResult.rowsAffected} dòng bị ảnh hưởng).
                </div>
              ) : (
                runResult.resultSets.map((rs, rsIdx) => (
                  <div
                    key={rsIdx}
                    className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-[#111622]"
                  >
                    <table className="w-full text-left border-collapse tabular-nums">
                      <thead>
                        <tr className="bg-slate-100 dark:bg-[#0E121B] text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                          {rs.columns.map((c, cIdx) => (
                            <th
                              key={cIdx}
                              className="px-3 py-2 font-semibold whitespace-nowrap border-r border-slate-200/70 dark:border-slate-800/70 last:border-r-0"
                            >
                              {c}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
                        {rs.rows.length === 0 ? (
                          <tr>
                            <td
                              colSpan={rs.columns.length}
                              className="px-3 py-5 text-center text-slate-400 font-sans"
                            >
                              (0 dòng trả về)
                            </td>
                          </tr>
                        ) : (
                          rs.rows.map((row, rIdx) => (
                            <tr
                              key={rIdx}
                              className="hover:bg-slate-50 dark:hover:bg-[#161C2C]/80 transition-colors"
                            >
                              {row.map((cell, cIdx) => (
                                <td
                                  key={cIdx}
                                  className="px-3 py-1.5 whitespace-nowrap border-r border-slate-200/40 dark:border-slate-800/40 last:border-r-0 text-slate-800 dark:text-slate-200"
                                >
                                  {cell === null ? (
                                    <span className="italic text-slate-400 dark:text-slate-500">
                                      NULL
                                    </span>
                                  ) : (
                                    String(cell)
                                  )}
                                </td>
                              ))}
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
