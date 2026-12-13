import React, { useEffect, useRef, useState } from 'react';
import type { OnMount } from '@monaco-editor/react';
import type { TableMeta } from '../types';
import { PracticeHistory } from './PracticeHistory';
import { ResultGrid } from './ResultGrid';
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
  GitBranch,
  Sparkles,
  Zap,
  Check,
} from 'lucide-react';
import { OptimizationFeedback, RunResponse, VisualizeResponse } from '../types';
import { QueryFlowVisualizer } from './QueryFlowVisualizer';
import { QueryFlowCanvas } from './QueryFlowCanvas';

const Editor = React.lazy(() => import('./LocalEditor'));

interface Props {
  hints?: string[];
  sql: string;
  onChange: (val: string) => void;
  onRun: (selection?: string, draft?: string) => void;
  historyKey?: string;
  tables?: TableMeta[];
  onVisualize?: () => void;
  onSubmit?: (draft?: string) => void;
  onReset: () => void;
  onNextQuestion?: () => void;
  insertRequest?: { token: string; seq: number } | null;
  theme?: 'dark' | 'light';
  running: boolean;
  visualizing?: boolean;
  submitting: boolean;
  runResult: RunResponse | null;
  traceResult?: VisualizeResponse | null;
  verdict: 'correct' | 'wrong' | null;
  optimization?: OptimizationFeedback | null;
  submitLabel?: string;
  hideSubmit?: boolean;
  readOnly?: boolean;
}

export const SqlEditorPane: React.FC<Props> = ({
  sql,
  onChange,
  onRun,
  historyKey, tables,
  onVisualize,
  onSubmit,
  onReset,
  onNextQuestion,
  insertRequest,
  theme = 'dark',
  running,
  visualizing = false,
  submitting,
  runResult,
  traceResult = null,
  verdict, hints,
  optimization = null,
  submitLabel = 'Nộp bài',
  hideSubmit = false, readOnly = false,
}) => {
  const onRunRef = useRef(onRun);
  const onSubmitRef = useRef(onSubmit);
  const editorRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [fontSize, setFontSize] = useState(14);
  const [outputPct, setOutputPct] = useState(44);
  const [isDraggingY, setIsDraggingY] = useState(false);
  const [outputTab, setOutputTab] = useState<'result' | 'flow'>('result');
  const [flowCanvasOpen, setFlowCanvasOpen] = useState(false);
  const [appliedSuggested, setAppliedSuggested] = useState(false);

  const schema = useRef(tables);
  schema.current = tables;
  const provider = useRef<{ dispose(): void }>();
  useEffect(() => () => provider.current?.dispose(), []);
  const run = () => {
    const editor = editorRef.current;
    const selected = historyKey && editor?.getModel()?.getValueInRange(editor.getSelection()).trim();
    setOutputTab('result');
    onRunRef.current(selected || undefined, editor?.getValue());
  };
  onRunRef.current = onRun;
  onSubmitRef.current = onSubmit;

  // Switch output tab automatically when a new trace or run arrives
  useEffect(() => {
    if (traceResult) setOutputTab('flow');
  }, [traceResult]);

  useEffect(() => {
    if (runResult) setOutputTab('result');
  }, [runResult]);

  useEffect(() => {
    setAppliedSuggested(false);
  }, [optimization]);

  const handleEditorMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    provider.current?.dispose();
    if (historyKey) provider.current = monaco.languages.registerCompletionItemProvider('sql', {
      triggerCharacters: ['.'],
      provideCompletionItems(model: import('monaco-editor').editor.ITextModel, position: import('monaco-editor').Position) {
        if (model !== editor.getModel()) return { suggestions: [] };
        const word = model.getWordUntilPosition(position);
        const range = new monaco.Range(position.lineNumber, word.startColumn, position.lineNumber, word.endColumn);
        const prefix = model.getLineContent(position.lineNumber).slice(0, word.startColumn - 1);
        const qualifier = prefix.match(/(\w+)\.$/)?.[1]?.toLowerCase();
        const kind = monaco.languages.CompletionItemKind;
        const suggestions: import('monaco-editor').languages.CompletionItem[] = [];
        for (const table of schema.current || []) {
          if (qualifier && table.name.toLowerCase() !== qualifier) continue;
          if (!qualifier) suggestions.push({ label: table.name, insertText: table.name, detail: table.note, range, kind: kind.Struct });
          for (const column of table.columns) {
            const name = column.split(/\s/)[0];
            suggestions.push({ label: name, insertText: name, detail: table.name + ' · ' + column, range, kind: kind.Field });
          }
        }
        return { suggestions };
      },
    });
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
      run();
    });
    editor.addCommand(
      monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.Enter,
      () => {
        onSubmitRef.current?.(editor.getValue());
      }
    );
  };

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

  useEffect(() => {
    if (!isDraggingY) return;
    const onMove = (e: MouseEvent) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const relY = e.clientY - rect.top;
      const pctFromBottom = ((rect.height - relY) / rect.height) * 100;
      setOutputPct(Math.max(20, Math.min(72, pctFromBottom)));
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
      <div className="flex flex-wrap items-center justify-between px-3.5 py-2 bg-slate-50 dark:bg-[#0E121B] border-b border-slate-200 dark:border-slate-800/80 shrink-0 gap-2">
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          {historyKey && <PracticeHistory storageKey={historyKey} sql={sql} restore={onChange} />}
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

        <div className="flex items-center gap-1.5">
          <button
            onClick={onReset}
            disabled={running || submitting || visualizing}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-white dark:bg-[#161C2C] hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700/80 disabled:opacity-50 transition"
            title="Xóa trắng trình soạn thảo"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Xóa</span>
          </button>

          {onVisualize && (
            <button
              onClick={() => {
                setOutputTab('flow');
                setFlowCanvasOpen(true);
                onVisualize();
              }}
              disabled={running || submitting || visualizing}
              title="Mở không gian kéo thả sơ đồ thực thi & dữ liệu từng bước"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-violet-600/12 hover:bg-violet-600/20 text-violet-700 dark:text-violet-300 border border-violet-500/30 disabled:opacity-50 transition"
            >
              {visualizing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <GitBranch className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">Luồng (Flow)</span>
            </button>
          )}

          <button
            onClick={run}
            disabled={running || submitting || visualizing}
            title={historyKey ? "Chạy phần bôi đen hoặc toàn bộ SQL (Ctrl+Enter)" : "Chạy thử (Ctrl+Enter)"}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-800 dark:bg-sky-600 hover:bg-slate-700 dark:hover:bg-sky-500 text-white disabled:opacity-50 transition shadow-sm"
          >
            {running ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current" />
            )}
            Chạy thử
          </button>

          {!hideSubmit && onSubmit && (
            <button
              onClick={() => onSubmit(editorRef.current?.getValue())}
              disabled={running || submitting || visualizing}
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

      {/* Strict Verdict Banner + Post-Correct Optimization Coach */}
      {verdict && (
        <div
          className={`animate-verdict border-b shrink-0 ${
            verdict === 'correct'
              ? 'bg-emerald-500/10 border-emerald-500/30'
              : 'bg-rose-500/12 border-rose-500/30'
          }`}
        >
          <div
            className={`flex items-center justify-between px-4 py-2.5 text-sm font-bold tracking-wide ${
              verdict === 'correct'
                ? 'text-emerald-700 dark:text-emerald-300'
                : 'text-rose-700 dark:text-rose-300'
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

          {verdict === 'wrong' && hints?.length ? (
            <details key={sql} className="px-4 pb-3 text-xs text-rose-800 dark:text-rose-200">
              <summary className="cursor-pointer font-semibold">Phân tích lỗi</summary>
              <ul className="mt-2 space-y-1 max-h-28 overflow-auto list-disc pl-4 break-words">
                {hints.map(hint => <li key={hint}>{hint}</li>)}
              </ul>
            </details>
          ) : null}
          {verdict === 'correct' && optimization && (
            <div className="px-4 pb-3">
              {optimization.cheerMessage && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-800 dark:text-emerald-200 font-medium">
                  <Sparkles className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span data-sql-cheer lang="vi" role="status">{optimization.cheerMessage}</span>
                </div>
              )}
              {optimization.hasOptimization && (
                <div className="mt-2 p-3 rounded-lg bg-white/80 dark:bg-[#111622] border border-amber-500/35 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-bold text-amber-700 dark:text-amber-300">
                      <Zap className="w-3.5 h-3.5 text-amber-500" />
                      <span>Gợi ý viết gọn & tối ưu hơn khi đi thi</span>
                    </div>
                    {optimization.suggestedSql && (
                      <button
                        onClick={() => {
                          onChange(optimization.suggestedSql || '');
                          setAppliedSuggested(true);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 text-[11px] font-semibold transition"
                      >
                        {appliedSuggested ? (
                          <>
                            <Check className="w-3 h-3" /> Đã áp dụng
                          </>
                        ) : (
                          'Thử bản tối ưu'
                        )}
                      </button>
                    )}
                  </div>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                    {optimization.tips.map((tip, idx) => (
                      <li key={idx}>{tip}</li>
                    ))}
                  </ul>
                  {optimization.suggestedSql && (
                    <pre className="p-2.5 rounded-md bg-slate-100 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-800 font-mono text-[11px] text-slate-800 dark:text-sky-200 overflow-x-auto whitespace-pre-wrap">
                      {optimization.suggestedSql}
                    </pre>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Editor Area */}
      <div className="flex-1 min-h-[130px] overflow-hidden">
        <React.Suspense fallback={<div className="p-4 text-xs">Đang mở trình soạn thảo…</div>}>
        <Editor
          height="100%"
          defaultLanguage="sql"
          theme={theme === 'dark' ? 'vs-dark' : 'light'}
          value={sql}
          onChange={(v) => onChange(v || '')}
          onMount={handleEditorMount}
          path={historyKey}
          options={{
            readOnly,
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
        </React.Suspense>
      </div>

      {/* Draggable Vertical Splitter */}
      <div
        onMouseDown={() => setIsDraggingY(true)}
        className="resizer-y bg-slate-200 dark:bg-slate-800/90 shrink-0"
        title="Kéo để thay đổi kích thước khung kết quả"
      />

      {/* Output & Flow Graph Area */}
      <div
        style={{ height: `${outputPct}%` }}
        className="min-h-[140px] flex flex-col bg-slate-50/70 dark:bg-[#0B0E14] overflow-hidden shrink-0"
      >
        <div className="flex items-center justify-between px-3 bg-slate-100/90 dark:bg-[#0E121B] border-b border-slate-200 dark:border-slate-800/80 text-xs shrink-0">
          <div className="flex items-center gap-1 pt-1">
            <button
              onClick={() => setOutputTab('result')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 font-semibold border-b-2 transition ${
                outputTab === 'result'
                  ? 'border-sky-500 text-slate-900 dark:text-slate-100'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Table2 className="w-3.5 h-3.5 text-sky-500 dark:text-sky-400" />
              Kết quả
            </button>
            {onVisualize && (
              <button
                onClick={() => setOutputTab('flow')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 font-semibold border-b-2 transition ${
                  outputTab === 'flow'
                    ? 'border-violet-500 text-slate-900 dark:text-slate-100'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <GitBranch className="w-3.5 h-3.5 text-violet-500 dark:text-violet-400" />
                Luồng thực thi (Graph)
              </button>
            )}
          </div>

          {outputTab === 'result' && runResult && (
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

          {outputTab === 'flow' && traceResult?.durationMs !== undefined && (
            <span className="text-slate-500 dark:text-slate-400 font-mono text-[11px] tabular-nums">
              {traceResult.durationMs} ms
            </span>
          )}
        </div>

        {outputTab === 'flow' && onVisualize ? (
          <div className="flex-1 overflow-hidden">
            <QueryFlowVisualizer
              trace={traceResult}
              loading={visualizing}
              onTriggerTrace={onVisualize}
              onOpenCanvas={() => setFlowCanvasOpen(true)}
            />
          </div>
        ) : (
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
                  Nhấn <strong className="text-slate-600 dark:text-slate-300">Chạy thử</strong> (Ctrl+Enter){historyKey && " để chạy phần bôi đen hoặc toàn bộ SQL"} để xem kết quả, hoặc{' '}
                  <strong className="text-slate-600 dark:text-slate-300">Luồng (Flow)</strong> để xem sơ đồ dữ liệu từng bước.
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
                    <ResultGrid key={rsIdx} result={rs} />
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Full-Screen Interactive Pan/Zoom/Drag Flow Canvas */}
      {onVisualize && (
        <QueryFlowCanvas
          open={flowCanvasOpen}
          onClose={() => setFlowCanvasOpen(false)}
          sql={sql}
          trace={traceResult}
          loading={visualizing}
          onRetrace={onVisualize}
        />
      )}
    </div>
  );
};
