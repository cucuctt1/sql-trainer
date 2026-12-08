import {
  DatabasePack,
  ExamGradeResponse,
  ExamMeta,
  ExamSession,
  HealthResponse,
  PreviewResponse,
  RunResponse,
  SubmitResponse,
  VisualizeResponse,
} from './types';

async function jsonFetch<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(txt || `HTTP ${res.status}`);
  }
  return res.json();
}

export const api = {
  health: () => jsonFetch<HealthResponse>('/api/health'),
  getDatabases: () => jsonFetch<{ databases: DatabasePack[] }>('/api/databases'),
  reloadDatabases: () =>
    jsonFetch<{ ok: boolean; count: number; examCount: number; databases: DatabasePack[]; exams: ExamMeta[] }>('/api/reload', {
      method: 'POST',
    }),
  getExams: () => jsonFetch<{ exams: ExamMeta[] }>('/api/exams'),
  startCuratedExam: (examId: string) =>
    jsonFetch<ExamSession>(`/api/exams/${encodeURIComponent(examId)}/start`, {
      method: 'POST',
    }),
  previewDatabase: (dbId: string) =>
    jsonFetch<PreviewResponse>(`/api/databases/${encodeURIComponent(dbId)}/preview`),
  runSql: (dbId: string, sql: string) =>
    jsonFetch<RunResponse>('/api/run', {
      method: 'POST',
      body: JSON.stringify({ dbId, sql }),
    }),
  visualizeSql: (dbId: string, sql: string) =>
    jsonFetch<VisualizeResponse>('/api/visualize', {
      method: 'POST',
      body: JSON.stringify({ dbId, sql }),
    }),
  submitSql: (dbId: string, questionId: string, sql: string) =>
    jsonFetch<SubmitResponse>('/api/submit', {
      method: 'POST',
      body: JSON.stringify({ dbId, questionId, sql }),
    }),
  generateExam: (dbId: string) =>
    jsonFetch<ExamSession>('/api/exam/generate', {
      method: 'POST',
      body: JSON.stringify({ dbId }),
    }),
  gradeExam: (dbId: string, answers: { questionId: string; sql: string }[]) =>
    jsonFetch<ExamGradeResponse>('/api/exam/grade', {
      method: 'POST',
      body: JSON.stringify({ dbId, answers }),
    }),
};
