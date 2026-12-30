import type { InterviewPrepDatabase } from '../db/database';
import type { InterviewResponse, Question } from '../types';
import type { LibraryIndex } from '../types/electron';

export interface DefaultRecordingsPayload {
  questions: Question[];
  responses: InterviewResponse[];
  index: LibraryIndex;
}

export async function loadDefaultRecordings(): Promise<DefaultRecordingsPayload> {
  if (typeof window !== 'undefined' && window.electronFS?.loadDefaultLibrary) {
    const loaded = await window.electronFS.loadDefaultLibrary();
    const questions: Question[] = loaded.questions.map(({ bytes, fileName: _f, ...meta }) => ({
      ...meta,
      mediaBlob: new Blob([bytes.buffer as ArrayBuffer], { type: meta.mimeType }),
    }));
    const responses: InterviewResponse[] = loaded.responses.map(
      ({ bytes, fileName: _f, ...meta }) => ({
        ...meta,
        mediaBlob: new Blob([bytes.buffer as ArrayBuffer], { type: meta.mimeType }),
      }),
    );
    const index: LibraryIndex = {
      questions: loaded.questions.map(({ bytes: _b, ...meta }) => meta),
      responses: loaded.responses.map(({ bytes: _b, ...meta }) => meta),
    };
    return { questions, responses, index };
  }

  const indexRes = await fetch('./default-recordings/library.json');
  if (!indexRes.ok) {
    return { questions: [], responses: [], index: { questions: [], responses: [] } };
  }

  const rawIndex = (await indexRes.json()) as Partial<LibraryIndex>;
  const index: LibraryIndex = {
    questions: Array.isArray(rawIndex.questions) ? rawIndex.questions : [],
    responses: Array.isArray(rawIndex.responses) ? rawIndex.responses : [],
  };

  const questions: Question[] = [];
  for (const q of index.questions) {
    const res = await fetch(`./default-recordings/media/${q.fileName}`);
    if (!res.ok) continue;
    const blob = await res.blob();
    questions.push({
      id: q.id,
      title: q.title,
      hasVideo: q.hasVideo,
      mimeType: q.mimeType,
      durationMs: q.durationMs,
      createdAt: q.createdAt,
      mediaBlob: new Blob([blob], { type: q.mimeType }),
    });
  }

  const responses: InterviewResponse[] = [];
  for (const r of index.responses) {
    const res = await fetch(`./default-recordings/media/${r.fileName}`);
    if (!res.ok) continue;
    const blob = await res.blob();
    responses.push({
      id: r.id,
      questionId: r.questionId,
      label: r.label,
      hasVideo: r.hasVideo,
      mimeType: r.mimeType,
      durationMs: r.durationMs,
      starred: r.starred,
      createdAt: r.createdAt,
      mediaBlob: new Blob([blob], { type: r.mimeType }),
    });
  }

  return { questions, responses, index };
}

export async function seedNewDefaultRecordingsToDb(
  database: InterviewPrepDatabase,
  alreadySeededIds: string[] = [],
): Promise<string[]> {
  const defaults = await loadDefaultRecordings();
  if (defaults.questions.length === 0 && defaults.responses.length === 0) {
    return [];
  }

  const seededSet = new Set(alreadySeededIds);
  const existingQuestionIds = new Set(
    (await database.questions.toArray()).map((q) => q.id),
  );
  const existingResponseIds = new Set(
    (await database.responses.toArray()).map((r) => r.id),
  );

  const newQuestions = defaults.questions.filter(
    (q) => !seededSet.has(q.id) && !existingQuestionIds.has(q.id),
  );
  const newResponses = defaults.responses.filter(
    (r) => !seededSet.has(r.id) && !existingResponseIds.has(r.id),
  );

  if (newQuestions.length === 0 && newResponses.length === 0) {
    return [];
  }

  await database.transaction('rw', database.questions, database.responses, async () => {
    if (newQuestions.length > 0) {
      await database.questions.bulkPut(newQuestions);
    }
    if (newResponses.length > 0) {
      await database.responses.bulkPut(newResponses);
    }
  });

  return [...newQuestions.map((q) => q.id), ...newResponses.map((r) => r.id)];
}

export async function seedDefaultRecordingsToDb(database: InterviewPrepDatabase): Promise<boolean> {
  const existingCount = await database.questions.count();
  if (existingCount > 0) return false;
  const added = await seedNewDefaultRecordingsToDb(database, []);
  return added.length > 0;
}
