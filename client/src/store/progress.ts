import { ExamHistoryEntry, ProgressStore, QuestionProgress } from '../types';

const STORAGE_KEY = 'sql_mastery_trainer_progress_v1';

const DEFAULT_STORE: ProgressStore = {
  questions: {},
  examHistory: [],
};

export function loadProgress(): ProgressStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STORE };
    const parsed = JSON.parse(raw);
    return {
      questions: parsed.questions || {},
      examHistory: parsed.examHistory || [],
    };
  } catch {
    return { ...DEFAULT_STORE };
  }
}

export function saveProgress(store: ProgressStore): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore storage quota errors
  }
}

export function recordSubmission(
  store: ProgressStore,
  questionId: string,
  verdict: 'correct' | 'wrong',
  sql: string
): ProgressStore {
  const prev: QuestionProgress = store.questions[questionId] || {
    status: 'unattempted',
    attempts: 0,
    wrongCount: 0,
    lastUpdated: Date.now(),
    needsReview: false,
  };

  const streak = verdict === 'correct' ? (prev.streak || 0) + 1 : 0;
  const delayDays = [0, 1, 3, 7, 14, 30][Math.min(streak, 5)];
  const next: QuestionProgress = {
    streak,
    nextReview: Date.now() + delayDays * 86400000,
    status: verdict === 'correct' ? 'solved' : prev.status === 'solved' ? 'solved' : 'wrong',
    attempts: prev.attempts + 1,
    wrongCount: verdict === 'wrong' ? prev.wrongCount + 1 : prev.wrongCount,
    lastSql: sql,
    lastUpdated: Date.now(),
    // If wrong -> flag for weak-spot review queue. If solved on retry, clear review flag.
    needsReview: verdict === 'wrong' ? true : false,
  };

  const updated: ProgressStore = {
    ...store,
    questions: {
      ...store.questions,
      [questionId]: next,
    },
  };
  saveProgress(updated);
  return updated;
}

export function saveDraftSql(store: ProgressStore, questionId: string, sql: string): ProgressStore {
  const prev: QuestionProgress = store.questions[questionId] || {
    status: 'unattempted',
    attempts: 0,
    wrongCount: 0,
    lastUpdated: Date.now(),
    needsReview: false,
  };
  const updated: ProgressStore = {
    ...store,
    questions: {
      ...store.questions,
      [questionId]: {
        ...prev,
        lastSql: sql,
      },
    },
  };
  saveProgress(updated);
  return updated;
}

export function recordExamResult(store: ProgressStore, entry: ExamHistoryEntry): ProgressStore {
  const updated: ProgressStore = {
    ...store,
    examHistory: [entry, ...store.examHistory].slice(0, 30),
  };
  saveProgress(updated);
  return updated;
}

export function clearAllProgress(): ProgressStore {
  const fresh = { ...DEFAULT_STORE };
  saveProgress(fresh);
  return fresh;
}
