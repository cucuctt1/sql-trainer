import React, { useMemo, useState } from 'react';
import {
  Clock,
  PlayCircle,
  CheckCircle2,
  XCircle,
  Send,
  Loader2,
  Trophy,
  RotateCcw,
  Shuffle,
  FileSpreadsheet,
  Database,
  Flag,
  LogOut,
} from 'lucide-react';
import { api } from '../api';
import {
  DatabasePack,
  ExamGradeResponse,
  ExamHistoryEntry,
  ExamMeta,
  ExamSession,
  ResultSet,
  RunResponse,
} from '../types';
import { ProblemPane } from './ProblemPane';
import { SqlEditorPane } from './SqlEditorPane';
import { DifficultyBadge, TypeBadge } from './badges';

interface Props {
  databases: DatabasePack[];
  exams: ExamMeta[];
  examHistory: ExamHistoryEntry[];
  theme: 'dark' | 'light';
  onExamCompleted: (entry: ExamHistoryEntry) => void;
}

export const ExamMode: React.FC<Props> = ({
  databases,
  exams,
  examHistory,
  theme,
  onExamCompleted,
}) => {
  const [selectedDbId, setSelectedDbId] = useState(databases[0]?.id || '');
  const [bankDbFilter, setBankDbFilter] = useState<string>('all');
  const [bankLevelFilter, setBankLevelFilter] = useState<string>('all');
  const [session, setSession] = useState<ExamSession | null>(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const [secondsLeft, setSecondsLeft] = useState(90 * 60);
  const [running, setRunning] = useState(false);
  const [runResult, setRunResult] = useState<RunResponse | null>(null);
  const [grading, setGrading] = useState(false);
  const [gradeResult, setGradeResult] = useState<ExamGradeResponse | null>(null);
  const [previewTables, setPreviewTables] = useState<Record<string, ResultSet> | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [startingId, setStartingId] = useState<string | null>(null);
  const [insertReq, setInsertReq] = useState<{ token: string; seq: number } | null>(null);

  const activeDb = databases.find((d) => d.id === (session?.dbId || selectedDbId)) || databases[0];

  React.useEffect(() => {
    if (!session || gradeResult) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [session, gradeResult]);

  const bestScoreByExam = useMemo(() => {
    const map = new Map<string, { correct: number; total: number }>();
    for (const h of examHistory) {
      if (!h.examId) continue;
      const cur = map.get(h.examId);
      if (!cur || h.correctCount > cur.correct) {
        map.set(h.examId, { correct: h.correctCount, total: h.total });
      }
    }
    return map;
  }, [examHistory]);

  const filteredExams = useMemo(() => {
    return exams.filter((e) => {
      if (bankDbFilter !== 'all' && e.dbId !== bankDbFilter) return false;
      if (bankLevelFilter !== 'all' && e.level !== bankLevelFilter) return false;
      return true;
    });
  }, [exams, bankDbFilter, bankLevelFilter]);

  const beginSession = (ex: ExamSession) => {
    setSession(ex);
    setActiveIdx(0);
    setAnswers({});
    setFlagged({});
    setSecondsLeft(ex.durationMinutes * 60);
    setRunResult(null);
    setGradeResult(null);
    setPreviewTables(null);
  };

  const handleStartCurated = async (examId: string) => {
    setStartingId(examId);
    try {
      const ex = await api.startCuratedExam(examId);
      beginSession(ex);
    } finally {
      setStartingId(null);
    }
  };

  const handleStartRandom = async () => {
    if (!selectedDbId) return;
    setStartingId('__random__');
    try {
      const ex = await api.generateExam(selectedDbId);
      beginSession(ex);
    } finally {
      setStartingId(null);
    }
  };

  const handleLoadPreview = async () => {
    if (!activeDb) return;
    setLoadingPreview(true);
    try {
      const p = await api.previewDatabase(activeDb.id);
      setPreviewTables(p.tables);
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleRun = async () => {
    if (!session) return;
    const q = session.questions[activeIdx];
    setRunning(true);
    try {
      const res = await api.runSql(session.dbId, answers[q.id] || '');
      setRunResult(res);
    } finally {
      setRunning(false);
    }
  };

  const handleFinishExam = async () => {
    if (!session) return;
    const answeredCount = session.questions.filter((q) => (answers[q.id] || '').trim()).length;
    if (
      !window.confirm(
        `Bạn đã viết bài cho ${answeredCount}/${session.questions.length} câu. Xác nhận nộp toàn bộ bài thi để chấm Đúng/Sai?`
      )
    ) {
      return;
    }
    setGrading(true);
    try {
      const payload = session.questions.map((q) => ({
        questionId: q.id,
        sql: answers[q.id] || '',
      }));
      const res = await api.gradeExam(session.dbId, payload);
      setGradeResult(res);
      onExamCompleted({
        id: `exam-${Date.now()}`,
        examId: session.examId,
        examTitle: session.examTitle,
        dbId: session.dbId,
        dbName: session.examTitle || session.dbName,
        date: Date.now(),
        correctCount: res.correctCount,
        total: res.total,
        timeSpentSeconds: session.durationMinutes * 60 - secondsLeft,
      });
    } finally {
      setGrading(false);
    }
  };

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const levelBadgeClass = (level: string) => {
    if (level.includes('Boss'))
      return 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30';
    if (level.includes('Nâng cao'))
      return 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25';
    return 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25';
  };

  // Exam Bank & Random Generator Lobby
  if (!session) {
    return (
      <div className="h-full overflow-y-auto bg-slate-50 dark:bg-[#0B0E14] px-6 py-7">
        <div className="max-w-6xl mx-auto space-y-6">
          {/* Header */}
          <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800/80">
            <div className="space-y-1">
              <h1 className="text-xl font-bold tracking-[-0.02em] text-slate-900 dark:text-slate-50 flex items-center gap-2">
                <FileSpreadsheet className="w-5 h-5 text-indigo-500" />
                Ngân hàng Đề Thi Thử ({exams.length} đề chuẩn)
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Mỗi đề 90 phút gồm 9 câu chuẩn cấu trúc thi thực tế (UPDATE, DELETE, ALTER, TRIGGER và 5 câu SELECT Dễ → Khó).
              </p>
            </div>

            {/* Compact Random Exam Generator */}
            <div className="flex items-center gap-2 flex-wrap">
              <select
                value={selectedDbId}
                onChange={(e) => setSelectedDbId(e.target.value)}
                className="bg-white dark:bg-[#111622] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 text-xs font-medium rounded-lg px-3 py-2 focus:outline-none focus:border-indigo-500"
              >
                {databases.map((db) => (
                  <option key={db.id} value={db.id}>
                    {db.order}. {db.name} ({db.questions.length} câu)
                  </option>
                ))}
              </select>
              <button
                onClick={handleStartRandom}
                disabled={startingId !== null}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition disabled:opacity-50 shadow-sm"
              >
                {startingId === '__random__' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Shuffle className="w-3.5 h-3.5" />
                )}
                Sinh đề ngẫu nhiên
              </button>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-sky-500" />
              <select
                value={bankDbFilter}
                onChange={(e) => setBankDbFilter(e.target.value)}
                className="bg-white dark:bg-[#111622] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 text-xs rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-indigo-500"
              >
                <option value="all">Tất cả CSDL ({exams.length} đề)</option>
                {databases.map((db) => (
                  <option key={db.id} value={db.id}>
                    {db.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1 flex-wrap">
              {(['all', 'Tiêu chuẩn', 'Nâng cao', 'Thực chiến Boss'] as const).map((lvl) => (
                <button
                  key={lvl}
                  onClick={() => setBankLevelFilter(lvl)}
                  className={`px-2.5 py-1 text-xs rounded-lg border transition ${
                    bankLevelFilter === lvl
                      ? 'bg-indigo-600 text-white border-indigo-600 font-semibold'
                      : 'bg-white dark:bg-[#111622] text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {lvl === 'all' ? 'Mọi cấp độ' : lvl}
                </button>
              ))}
            </div>
          </div>

          {/* Curated Exam Bank List */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111622] divide-y divide-slate-200/80 dark:divide-slate-800/80 overflow-hidden">
            {filteredExams.map((ex) => {
              const best = bestScoreByExam.get(ex.id);
              const isPassed = best && best.correct === best.total;
              return (
                <div
                  key={ex.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-[#161C2C]/60 transition"
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 text-[10px] font-mono rounded bg-slate-100 dark:bg-slate-800 text-sky-600 dark:text-sky-300 border border-slate-200 dark:border-slate-700">
                        {ex.dbShortName}
                      </span>
                      <span
                        className={`px-2 py-0.5 text-[10px] font-semibold rounded border ${levelBadgeClass(
                          ex.level
                        )}`}
                      >
                        {ex.level}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                        {ex.durationMinutes}p • {ex.questionCount} câu
                      </span>
                      {best && (
                        <span
                          className={`text-[11px] font-mono font-bold tabular-nums ${
                            isPassed
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          • Cao nhất: {best.correct}/{best.total}
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {ex.title}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed max-w-[72ch]">
                      {ex.description}
                    </p>
                  </div>

                  <button
                    onClick={() => handleStartCurated(ex.id)}
                    disabled={startingId !== null}
                    className="shrink-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600/10 hover:bg-indigo-600 text-indigo-600 dark:text-indigo-300 hover:text-white border border-indigo-500/30 text-xs font-semibold transition disabled:opacity-50"
                  >
                    {startingId === ex.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <PlayCircle className="w-3.5 h-3.5" />
                    )}
                    Bắt đầu làm đề
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // Final Result Summary screen
  if (gradeResult) {
    const score10 = ((gradeResult.correctCount / Math.max(1, gradeResult.total)) * 10).toFixed(1);
    return (
      <div className="h-full overflow-y-auto bg-slate-50 dark:bg-[#0B0E14] px-6 py-8">
        <div className="max-w-3xl mx-auto space-y-6">
          <div className="p-6 rounded-2xl bg-white dark:bg-[#111622] border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="p-3 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
                <Trophy className="w-7 h-7" />
              </div>
              <div className="tabular-nums">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Kết quả — {session.examTitle || session.dbName}
                </div>
                <div className="text-2xl font-bold text-slate-900 dark:text-slate-50">
                  {gradeResult.correctCount} / {gradeResult.total} câu đúng{' '}
                  <span className="text-indigo-600 dark:text-indigo-400">({score10}/10)</span>
                </div>
              </div>
            </div>
            <button
              onClick={() => {
                setSession(null);
                setGradeResult(null);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Quay lại Ngân hàng đề
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111622] divide-y divide-slate-200/80 dark:divide-slate-800/80 overflow-hidden">
            {session.questions.map((q, idx) => {
              const r = gradeResult.results.find((x) => x.questionId === q.id);
              const isOk = r?.verdict === 'correct';
              return (
                <div key={q.id} className="p-4 flex items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono text-slate-400">Câu {idx + 1}</span>
                      <DifficultyBadge difficulty={q.difficulty} />
                      <TypeBadge type={q.type} />
                    </div>
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {q.title}
                    </div>
                  </div>
                  <div
                    className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-bold border ${
                      isOk
                        ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                        : 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/30'
                    }`}
                  >
                    {isOk ? (
                      <>
                        <CheckCircle2 className="w-4 h-4" /> CORRECT
                      </>
                    ) : (
                      <>
                        <XCircle className="w-4 h-4" /> WRONG
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // Active Exam Arena
  const currentQ = session.questions[activeIdx];
  const answeredCount = session.questions.filter((q) => (answers[q.id] || '').trim()).length;
  const isFlagged = Boolean(flagged[currentQ.id]);

  return (
    <div className="flex flex-col h-full bg-slate-50 dark:bg-[#0B0E14] overflow-hidden">
      {/* Exam top bar */}
      <div className="flex items-center justify-between px-4 py-2 bg-white dark:bg-[#0E121B] border-b border-slate-200 dark:border-slate-800/80 gap-3 flex-wrap shrink-0">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {session.questions.map((q, idx) => {
            const hasCode = Boolean((answers[q.id] || '').trim());
            const qFlag = Boolean(flagged[q.id]);
            return (
              <button
                key={q.id}
                onClick={() => {
                  setActiveIdx(idx);
                  setRunResult(null);
                }}
                className={`relative px-2.5 py-1 rounded-md text-xs font-mono font-semibold border transition tabular-nums ${
                  idx === activeIdx
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : hasCode
                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                    : 'bg-slate-100 dark:bg-[#141925] text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Câu {idx + 1}
                {qFlag && (
                  <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-amber-400" />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2.5">
          <span className="hidden md:inline text-xs font-mono text-slate-400 tabular-nums">
            Đã làm {answeredCount}/{session.questions.length}
          </span>

          <button
            onClick={() =>
              setFlagged((prev) => ({ ...prev, [currentQ.id]: !prev[currentQ.id] }))
            }
            title="Đánh dấu câu này để xem lại"
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition ${
              isFlagged
                ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/40'
                : 'bg-white dark:bg-[#161C2C] text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Flag className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Đánh dấu</span>
          </button>

          <div
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-mono text-xs font-bold border tabular-nums ${
              secondsLeft < 600
                ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/40'
                : 'bg-slate-100 dark:bg-[#141925] text-amber-600 dark:text-amber-300 border-slate-200 dark:border-slate-800'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            {formatTime(secondsLeft)}
          </div>

          <button
            onClick={handleFinishExam}
            disabled={grading}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition disabled:opacity-50 shadow-sm"
          >
            {grading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            Nộp bài thi
          </button>

          <button
            onClick={() => {
              if (window.confirm('Thoát bài thi hiện tại? Tiến độ bài thi chưa nộp sẽ bị hủy.')) {
                setSession(null);
              }
            }}
            title="Thoát chế độ thi"
            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Split Workspace */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
        <div className="lg:col-span-5 h-full overflow-hidden border-r border-slate-200 dark:border-slate-800/80">
          {activeDb && (
            <ProblemPane
              db={activeDb}
              question={currentQ}
              questionIndex={activeIdx}
              totalQuestions={session.questions.length}
              onPrev={
                activeIdx > 0
                  ? () => {
                      setActiveIdx(activeIdx - 1);
                      setRunResult(null);
                    }
                  : undefined
              }
              onNext={
                activeIdx < session.questions.length - 1
                  ? () => {
                      setActiveIdx(activeIdx + 1);
                      setRunResult(null);
                    }
                  : undefined
              }
              onInsertToken={(token) => setInsertReq({ token, seq: Date.now() })}
              previewTables={previewTables}
              loadingPreview={loadingPreview}
              onLoadPreview={handleLoadPreview}
            />
          )}
        </div>
        <div className="lg:col-span-7 h-full overflow-hidden">
          <SqlEditorPane
            sql={answers[currentQ.id] || ''}
            onChange={(val) => setAnswers((prev) => ({ ...prev, [currentQ.id]: val }))}
            onRun={handleRun}
            onReset={() => setAnswers((prev) => ({ ...prev, [currentQ.id]: '' }))}
            insertRequest={insertReq}
            theme={theme}
            running={running}
            submitting={false}
            runResult={runResult}
            verdict={null}
            hideSubmit
          />
        </div>
      </div>
    </div>
  );
};
