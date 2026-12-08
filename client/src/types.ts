export type Difficulty = 'easy' | 'medium' | 'hard' | 'boss';
export type QuestionType = 'select' | 'dml' | 'ddl' | 'trigger';

export interface TableMeta {
  name: string;
  columns: string[];
  note: string;
}

export interface Question {
  id: string;
  title: string;
  difficulty: Difficulty;
  type: QuestionType;
  skills: string[];
  prompt: string;
}

export interface DatabasePack {
  id: string;
  order: number;
  name: string;
  shortName: string;
  description: string;
  tables: TableMeta[];
  questions: Question[];
}

export interface ResultSet {
  columns: string[];
  rows: (string | number | null)[][];
}

export interface RunResponse {
  ok: boolean;
  error: string | null;
  messages: string[];
  resultSets: ResultSet[];
  rowsAffected: number;
  durationMs?: number;
}

export interface SubmitResponse {
  verdict: 'correct' | 'wrong';
}

export interface HealthResponse {
  ok: boolean;
  engine: string;
  instance: string;
  sandboxDb: string;
  version: string | null;
  error: string | null;
}

export interface PreviewResponse {
  dbId: string;
  tables: Record<string, ResultSet>;
}

export interface ExamMeta {
  id: string;
  order: number;
  title: string;
  dbId: string;
  dbName: string;
  dbShortName: string;
  level: string;
  durationMinutes: number;
  description: string;
  questionCount: number;
}

export interface ExamSession {
  examId?: string;
  examTitle?: string;
  dbId: string;
  dbName: string;
  durationMinutes: number;
  questions: Question[];
}

export interface ExamGradeResponse {
  dbId: string;
  total: number;
  correctCount: number;
  results: { questionId: string; verdict: 'correct' | 'wrong' }[];
}

export interface QuestionProgress {
  status: 'unattempted' | 'wrong' | 'solved';
  attempts: number;
  wrongCount: number;
  lastSql?: string;
  lastUpdated: number;
  needsReview: boolean;
}

export interface ExamHistoryEntry {
  id: string;
  examId?: string;
  examTitle?: string;
  dbId: string;
  dbName: string;
  date: number;
  correctCount: number;
  total: number;
  timeSpentSeconds: number;
}

export interface ProgressStore {
  questions: Record<string, QuestionProgress>;
  examHistory: ExamHistoryEntry[];
}
