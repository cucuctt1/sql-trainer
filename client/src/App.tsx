import { remember } from './components/PracticeHistory';
import { practiceCheer } from './practiceCheer';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Database,
  Code2,
  BarChart3,
  Clock,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Flame,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  Moon,
} from 'lucide-react';
import { api } from './api';
import {
  clearAllProgress,
  loadProgress,
  recordExamResult,
  recordSubmission,
  saveDraftSql,
} from './store/progress';
import {
  DatabasePack,
  ExamHistoryEntry,
  ExamMeta,
  HealthResponse,
  OptimizationFeedback,
  ProgressStore,
  Question,
  ResultSet,
  RunResponse,
  VisualizeResponse,
} from './types';
import { Sidebar } from './components/Sidebar';
import { ProblemPane } from './components/ProblemPane';
import { SqlEditorPane } from './components/SqlEditorPane';
import { MasteryDashboard } from './components/MasteryDashboard';
import { ExamMode } from './components/ExamMode';
import { DIFFICULTY_META } from './components/badges';

type Mode = 'practice' | 'mastery' | 'exam';

export default function App() {
  const [mode, setMode] = useState<Mode>(() => sessionStorage.getItem('sql-trainer.active-exam') ? 'exam' : 'practice');
  const [databases, setDatabases] = useState<DatabasePack[]>([]);
  const [exams, setExams] = useState<ExamMeta[]>([]);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [activeDbId, setActiveDbId] = useState<string>('');
  const [activeQuestionId, setActiveQuestionId] = useState<string>('');
  const [sql, setSql] = useState<string>('');
  const [running, setRunning] = useState(false);
  const [visualizing, setVisualizing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [runResult, setRunResult] = useState<RunResponse | null>(null);
  const [traceResult, setTraceResult] = useState<VisualizeResponse | null>(null);
  const [hints, setHints] = useState<string[]>([]);
  const [verdict, setVerdict] = useState<'correct' | 'wrong' | null>(null);
  const [optimization, setOptimization] = useState<OptimizationFeedback | null>(null);
  const [previewCache, setPreviewCache] = useState<Record<string, Record<string, ResultSet>>>({});
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [progress, setProgress] = useState<ProgressStore>(() => loadProgress());

  // IDE UX states: theme, collapsible sidebar, resizable problem/editor split, click-to-insert
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('sql_trainer_theme');
    return saved === 'light' ? 'light' : 'dark';
  });
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [problemPct, setProblemPct] = useState(44);
  const [draggingX, setDraggingX] = useState(false);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const [insertReq, setInsertReq] = useState<{ token: string; seq: number } | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('sql_trainer_theme', theme);
  }, [theme]);

  // Ctrl+B toggles sidebar in practice mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setSidebarOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Drag horizontal split between ProblemPane and SqlEditorPane
  useEffect(() => {
    if (!draggingX) return;
    const onMove = (e: MouseEvent) => {
      const el = workspaceRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const pct = ((e.clientX - rect.left) / rect.width) * 100;
      setProblemPct(Math.max(26, Math.min(64, pct)));
    };
    const onUp = () => setDraggingX(false);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [draggingX]);

  useEffect(() => {
    api.health().then(setHealth).catch(() => {});
    api.getExams().then(({ exams: exs }) => setExams(exs)).catch(() => {});
    api.getDatabases().then(({ databases: dbs }) => {
      setDatabases(dbs);
      if (dbs.length > 0) {
        const firstDb = dbs.find(db => db.id === localStorage.getItem('practice.db')) || dbs[0];
        setActiveDbId(firstDb.id);
        if (firstDb.questions.length > 0) {
          const firstQ = firstDb.questions.find(q => q.id === localStorage.getItem('practice.question')) || firstDb.questions[0];
          setActiveQuestionId(firstQ.id);
          setSql(loadProgress().questions[firstQ.id]?.lastSql || '');
        }
      }
    });
  }, []);

  const activeDb = databases.find((d) => d.id === activeDbId) || databases[0] || null;

  const sortedDbQuestions = useMemo(() => {
    if (!activeDb) return [];
    return [...activeDb.questions].sort(
      (a, b) =>
        (DIFFICULTY_META[a.difficulty]?.order || 9) -
        (DIFFICULTY_META[b.difficulty]?.order || 9)
    );
  }, [activeDb]);

  const activeQuestion =
    sortedDbQuestions.find((q) => q.id === activeQuestionId) || sortedDbQuestions[0] || null;
  const activeQuestionIdx = activeQuestion
    ? sortedDbQuestions.findIndex((q) => q.id === activeQuestion.id)
    : -1;

  const historyKey = 'practice.history.' + activeDbId + '.' + activeQuestionId;
  const revision = useRef(0);
  useEffect(() => {
    if (!activeQuestionId) return;
    localStorage.setItem('practice.db', activeDbId);
    localStorage.setItem('practice.question', activeQuestionId);
    setInsertReq(null);
  }, [activeDbId, activeQuestionId]);

  const reviewCount = Object.values(progress.questions).filter((p) => p.needsReview).length;

  const handleSelectDb = (dbId: string) => {
    revision.current++;
    setActiveDbId(dbId);
    const db = databases.find((d) => d.id === dbId);
    if (db && db.questions.length > 0) {
      const sorted = [...db.questions].sort(
        (a, b) =>
          (DIFFICULTY_META[a.difficulty]?.order || 9) -
          (DIFFICULTY_META[b.difficulty]?.order || 9)
      );
      const q = sorted[0];
      setActiveQuestionId(q.id);
      setSql(progress.questions[q.id]?.lastSql || '');
      setRunResult(null);
      setTraceResult(null);
      setVerdict(null);
      setOptimization(null);
    }
  };

  const handleSelectQuestion = (q: Question) => {
    revision.current++;
    setActiveQuestionId(q.id);
    setSql(progress.questions[q.id]?.lastSql || '');
    setRunResult(null);
    setTraceResult(null);
    setVerdict(null);
    setOptimization(null);
  };

  const handleJumpToQuestion = (dbId: string, q: Question) => {
    revision.current++;
    setActiveDbId(dbId);
    setActiveQuestionId(q.id);
    setSql(progress.questions[q.id]?.lastSql || '');
    setRunResult(null);
    setTraceResult(null);
    setVerdict(null);
    setOptimization(null);
    setMode('practice');
  };

  const handleSqlChange = (val: string) => {
    revision.current++;
    setVerdict(null);
    setOptimization(null);
    setTraceResult(null);
    setSql(val);
    if (activeQuestion) {
      setProgress((prev) => saveDraftSql(prev, activeQuestion.id, val));
    }
  };

  const handleRun = async (selection?: string, draft = sql) => {
    const query = selection || draft;
    if (!activeDb) return;
    if (running || submitting || visualizing) return;
    const version = revision.current;
    remember(historyKey, draft, selection ? 'Chạy vùng chọn' : 'Chạy thử');
    setRunResult(null);
    setRunning(true);
    setVerdict(null);
    setOptimization(null);
    try {
      const res = await api.runSql(activeDb.id, query);
      if (version !== revision.current) return;
      setRunResult(res);
    } catch (err: any) {
      if (version !== revision.current) return;
      setRunResult({
        ok: false,
        error: err?.message || 'Lỗi kết nối API.',
        messages: [],
        resultSets: [],
        rowsAffected: 0,
      });
    } finally {
      setRunning(false);
    }
  };

  const handleVisualize = async () => {
    if (!activeDb) return;
    const version = revision.current;
    remember(historyKey, sql, 'Luồng');
    setVisualizing(true);
    try {
      const res = await api.visualizeSql(activeDb.id, sql);
      if (version === revision.current) setTraceResult(res);
    } catch (err: any) {
      if (version === revision.current) setTraceResult({ ok: false, error: err?.message || 'Lỗi phân tích luồng.' });
    } finally {
      setVisualizing(false);
    }
  };

  const handleSubmit = async (draft = sql) => {
    if (!activeDb || !activeQuestion) return;
    if (running || submitting || visualizing) return;
    const version = revision.current;
    remember(historyKey, draft, 'Nộp bài');
    setSubmitting(true);
    setVerdict(null);
    setOptimization(null);
    try {
      const res = await api.submitSql(activeDb.id, activeQuestion.id, draft);
      if (version !== revision.current) return;
      setHints(res.hints || ['Chạy thử để kiểm tra lỗi SQL và đối chiếu kết quả với yêu cầu đề bài.']);
      setVerdict(res.verdict);
      setOptimization(res.verdict === 'correct' ? {
        hasOptimization: false, tips: [], suggestedSql: null,
        ...res.optimization,
        cheerMessage: practiceCheer(activeQuestion, progress.questions[activeQuestion.id]),
      } : null);
      setProgress((prev) => recordSubmission(prev, activeQuestion.id, res.verdict, draft));
    } catch {
      if (version !== revision.current) return;
      setRunResult({ ok: false, error: 'Không thể chấm bài. Kiểm tra kết nối rồi nộp lại.', messages: [], resultSets: [], rowsAffected: 0 });
      setOptimization(null);
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoadPreview = async () => {
    if (!activeDb) return;
    if (previewCache[activeDb.id]) return;
    setLoadingPreview(true);
    try {
      const data = await api.previewDatabase(activeDb.id);
      setPreviewCache((prev) => ({ ...prev, [activeDb.id]: data.tables }));
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleReloadPacks = async () => {
    setReloading(true);
    try {
      const res = await api.reloadDatabases();
      setDatabases(res.databases);
      if (res.exams) setExams(res.exams);
      setPreviewCache({});
    } finally {
      setReloading(false);
    }
  };

  const handleExamCompleted = (entry: ExamHistoryEntry) => {
    setProgress((prev) => recordExamResult(prev, entry));
  };

  const prevQuestion =
    activeQuestionIdx > 0 ? () => handleSelectQuestion(sortedDbQuestions[activeQuestionIdx - 1]) : undefined;
  const nextQuestion =
    activeQuestionIdx >= 0 && activeQuestionIdx < sortedDbQuestions.length - 1
      ? () => handleSelectQuestion(sortedDbQuestions[activeQuestionIdx + 1])
      : undefined;

  return (
    <div className="flex flex-col h-screen bg-slate-50 dark:bg-[#0B0E14] text-slate-900 dark:text-slate-100 overflow-hidden">
      {/* Global Top Bar */}
      <header className="h-12 shrink-0 px-3.5 bg-white dark:bg-[#0E121B] border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {mode === 'practice' && (
            <button
              onClick={() => setSidebarOpen((v) => !v)}
              title="Ẩn/hiện danh sách câu hỏi (Ctrl+B)"
              className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              {sidebarOpen ? (
                <PanelLeftClose className="w-4 h-4" />
              ) : (
                <PanelLeftOpen className="w-4 h-4" />
              )}
            </button>
          )}

          <div className="flex items-center gap-2 shrink-0">
            <div className="w-6 h-6 rounded-md bg-indigo-600 flex items-center justify-center font-mono font-bold text-[10px] text-white">
              SQL
            </div>
            <span className="font-bold text-sm tracking-[-0.02em] text-slate-900 dark:text-slate-100 hidden sm:inline">
              Mastery Trainer
            </span>
          </div>

          {/* Mode Navigation */}
          <nav className="flex items-center gap-0.5 bg-slate-100 dark:bg-[#141925] p-0.5 rounded-lg border border-slate-200/80 dark:border-slate-800 text-xs">
            <button
              onClick={() => setMode('practice')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md font-medium transition ${
                mode === 'practice'
                  ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Code2 className="w-3.5 h-3.5" />
              Luyện tập
            </button>
            <button
              onClick={() => setMode('mastery')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md font-medium transition ${
                mode === 'mastery'
                  ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              Kỹ năng
              {reviewCount > 0 && (
                <span className="inline-flex items-center gap-0.5 px-1.5 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-300 text-[10px] font-bold tabular-nums">
                  <Flame className="w-2.5 h-2.5" />
                  {reviewCount}
                </span>
              )}
            </button>
            <button
              onClick={() => setMode('exam')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md font-medium transition ${
                mode === 'exam'
                  ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              Ngân hàng đề ({exams.length})
            </button>
          </nav>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2">
          {mode === 'practice' && databases.length > 0 && (
            <div className="flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5 text-sky-500 hidden md:inline" />
              <select
                value={activeDbId}
                onChange={(e) => handleSelectDb(e.target.value)}
                className="bg-slate-100 dark:bg-[#141925] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 text-xs font-medium rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-indigo-500 max-w-[230px]"
              >
                {databases.map((db) => (
                  <option key={db.id} value={db.id}>
                    {db.order}. {db.name} ({db.questions.length})
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            title={theme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
            className="p-1.5 rounded-lg bg-slate-100 dark:bg-[#141925] hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 transition"
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>

          <button
            onClick={handleReloadPacks}
            disabled={reloading}
            title="Tải lại CSDL & Ngân hàng đề từ content/"
            className="p-1.5 rounded-lg bg-slate-100 dark:bg-[#141925] hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${reloading ? 'animate-spin' : ''}`} />
          </button>

          <div
            className={`hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-mono border ${
              health?.ok
                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                : 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25'
            }`}
            title={health?.version || health?.error || 'SQL Server'}
          >
            {health?.ok ? (
              <CheckCircle2 className="w-3 h-3" />
            ) : (
              <AlertCircle className="w-3 h-3" />
            )}
            <span>{health?.ok ? 'SQL Server' : 'Offline'}</span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 overflow-hidden">
        {mode === 'practice' && activeDb && activeQuestion && (
          <div className="h-full flex overflow-hidden">
            {sidebarOpen && (
              <div className="w-[270px] shrink-0 h-full overflow-hidden">
                <Sidebar
                  db={activeDb}
                  activeQuestionId={activeQuestion.id}
                  progress={progress}
                  onSelectQuestion={handleSelectQuestion}
                />
              </div>
            )}

            <div ref={workspaceRef} className="flex-1 flex h-full overflow-hidden min-w-0">
              <div
                style={{ width: `${problemPct}%` }}
                className="h-full overflow-hidden shrink-0"
              >
                <ProblemPane
                  sql={sql}
                  db={activeDb}
                  question={activeQuestion}
                  questionIndex={activeQuestionIdx}
                  totalQuestions={sortedDbQuestions.length}
                  onPrev={prevQuestion}
                  onNext={nextQuestion}
                  onInsertToken={(token) => setInsertReq({ token, seq: Date.now() })}
                  previewTables={previewCache[activeDb.id] || null}
                  loadingPreview={loadingPreview}
                  onLoadPreview={handleLoadPreview}
                />
              </div>

              <div
                onMouseDown={() => setDraggingX(true)}
                className="resizer-x bg-slate-200 dark:bg-slate-800/90 shrink-0"
                title="Kéo để thay đổi kích thước khung Đề bài / SQL Editor"
              />

              <div className="flex-1 h-full overflow-hidden min-w-0">
                <SqlEditorPane
                  historyKey={historyKey}
                  tables={activeDb.tables}
                  sql={sql}
                  onChange={handleSqlChange}
                  onRun={handleRun}
                  onVisualize={handleVisualize}
                  onSubmit={handleSubmit}
                  onReset={() => {
                    remember(historyKey, sql, 'Trước khi xóa');
                    handleSqlChange('');
                    setRunResult(null);
                    setTraceResult(null);
                    setVerdict(null);
                    setOptimization(null);
                  }}
                  onNextQuestion={nextQuestion}
                  insertRequest={insertReq}
                  theme={theme}
                  running={running}
                  visualizing={visualizing}
                  submitting={submitting}
                  runResult={runResult}
                  traceResult={traceResult}
                  hints={hints}
                  verdict={verdict}
                  optimization={optimization}
                />
              </div>
            </div>
          </div>
        )}

        {mode === 'mastery' && (
          <MasteryDashboard
            databases={databases}
            progress={progress}
            onJumpToQuestion={handleJumpToQuestion}
            onResetProgress={() => setProgress(clearAllProgress())}
          />
        )}

        {databases.length > 0 && (
          <div className={mode === 'exam' ? 'h-full' : 'hidden'}>
          <ExamMode
            databases={databases}
            exams={exams}
            examHistory={progress.examHistory}
            theme={theme}
            onExamCompleted={handleExamCompleted}
          />
          </div>
        )}
      </main>
    </div>
  );
}
