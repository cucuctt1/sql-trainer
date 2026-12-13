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

export interface OptimizationFeedback {
  hasOptimization: boolean;
  cheerMessage: string | null;
  tips: string[];
  suggestedSql: string | null;
}

export interface SubmitResponse {
  hints?: string[];
  verdict: 'correct' | 'wrong';
  durationMs?: number;
  optimization?: OptimizationFeedback;
}

export interface TraceNode {
  decisions?: ResultSet['rows'];
  preview?: string;
  id: string;
  lane: 'main' | 'branch';
  stepNumber: number | null;
  stage: string;
  title: string;
  clause: string;
  targetNodeId?: string;
  branchGroup?: string;
  branchTitle?: string;
  branchStepNumber?: number | null;
  isCorrelated?: boolean;
  delta: number | null;
  columns: string[];
  rows: (string | number | null)[][];
  rowCount: number;
  truncated?: boolean;
}

export interface TraceEdge {
  from: string;
  to: string;
  label: string;
  isBranch?: boolean;
}

export interface VisualizeResponse {
  ok: boolean;
  error?: string;
  mode?: 'select' | 'dml' | 'other';
  durationMs?: number;
  nodes?: TraceNode[];
  edges?: TraceEdge[];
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
  results: { questionId: string; hints?: string[]; verdict: 'correct' | 'wrong' }[];
}

export interface QuestionProgress {
  streak?: number;
  nextReview?: number;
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
  missed?: string[];
}

export interface ProgressStore {
  questions: Record<string, QuestionProgress>;
  examHistory: ExamHistoryEntry[];
}
