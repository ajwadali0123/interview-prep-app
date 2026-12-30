import Dexie, { type EntityTable } from 'dexie';
import type { InterviewResponse, MockInterview, Question } from '../types';

export class InterviewPrepDatabase extends Dexie {
  questions!: EntityTable<Question, 'id'>;
  responses!: EntityTable<InterviewResponse, 'id'>;
  mockInterviews!: EntityTable<MockInterview, 'id'>;

  constructor(name = 'InterviewPrepStudioDB') {
    super(name);
    this.version(1).stores({
      questions: 'id, createdAt',
      responses: 'id, questionId, createdAt, starred',
    });
    this.version(2).stores({
      questions: 'id, createdAt',
      responses: 'id, questionId, createdAt, starred',
      mockInterviews: 'id, createdAt, starred',
    });
  }
}

export const db = new InterviewPrepDatabase();

export async function createQuestion(
  input: Omit<Question, 'id' | 'createdAt'>,
  database: InterviewPrepDatabase = db,
): Promise<Question> {
  const question: Question = {
    ...input,
    id: crypto.randomUUID(),
    title: input.title.trim() || 'Untitled Question',
    createdAt: Date.now(),
  };
  await database.questions.add(question);
  return question;
}

export async function updateQuestionTitle(
  id: string,
  title: string,
  database: InterviewPrepDatabase = db,
): Promise<void> {
  const trimmed = title.trim();
  if (!trimmed) return;
  await database.questions.update(id, { title: trimmed });
}

export async function updateQuestionMedia(
  id: string,
  media: Pick<Question, 'hasVideo' | 'mediaBlob' | 'mimeType' | 'durationMs'> & { title?: string },
  database: InterviewPrepDatabase = db,
): Promise<void> {
  const trimmedTitle = media.title?.trim();
  await database.questions.update(id, {
    hasVideo: media.hasVideo,
    mediaBlob: media.mediaBlob,
    mimeType: media.mimeType,
    durationMs: media.durationMs,
    ...(trimmedTitle ? { title: trimmedTitle } : {}),
  });
}

export async function deleteQuestion(
  id: string,
  database: InterviewPrepDatabase = db,
): Promise<void> {
  await database.transaction('rw', database.questions, database.responses, async () => {
    await database.responses.where('questionId').equals(id).delete();
    await database.questions.delete(id);
  });
}

export async function createResponse(
  input: Omit<InterviewResponse, 'id' | 'createdAt' | 'starred'>,
  database: InterviewPrepDatabase = db,
): Promise<InterviewResponse> {
  const trimmedLabel = input.label?.trim();
  const trimmedNotes = input.notes?.trim();
  const trimmedTranscript = input.transcript?.trim();
  const response: InterviewResponse = {
    ...input,
    id: crypto.randomUUID(),
    label: trimmedLabel || undefined,
    notes: trimmedNotes || undefined,
    transcript: trimmedTranscript || undefined,
    starred: false,
    createdAt: Date.now(),
  };
  await database.responses.add(response);
  return response;
}

export async function updateResponseLabel(
  id: string,
  label: string,
  database: InterviewPrepDatabase = db,
): Promise<void> {
  const trimmed = label.trim();
  await database.responses.update(id, { label: trimmed || undefined });
}

export async function updateResponseNotes(
  id: string,
  notes: string,
  database: InterviewPrepDatabase = db,
): Promise<void> {
  const trimmed = notes.trim();
  await database.responses.update(id, { notes: trimmed || undefined });
}

export async function updateResponseTranscript(
  id: string,
  transcript: string,
  database: InterviewPrepDatabase = db,
): Promise<void> {
  const trimmed = transcript.trim();
  await database.responses.update(id, { transcript: trimmed || undefined });
}

export async function toggleResponseStar(
  id: string,
  database: InterviewPrepDatabase = db,
): Promise<boolean> {
  const existing = await database.responses.get(id);
  if (!existing) return false;
  const next = !existing.starred;
  await database.responses.update(id, { starred: next });
  return next;
}

export async function deleteResponses(
  ids: string[],
  database: InterviewPrepDatabase = db,
): Promise<void> {
  if (ids.length === 0) return;
  await database.responses.bulkDelete(ids);
}

export async function getResponsesSortedByDate(
  questionId: string,
  database: InterviewPrepDatabase = db,
): Promise<InterviewResponse[]> {
  const items = await database.responses.where('questionId').equals(questionId).toArray();
  return items.sort((a, b) => b.createdAt - a.createdAt);
}

export async function createMockInterview(
  input: Omit<MockInterview, 'id' | 'createdAt' | 'starred'>,
  database: InterviewPrepDatabase = db,
): Promise<MockInterview> {
  const interview: MockInterview = {
    ...input,
    id: crypto.randomUUID(),
    label: input.label?.trim() || undefined,
    notes: input.notes?.trim() || undefined,
    transcript: input.transcript?.trim() || undefined,
    starred: false,
    createdAt: Date.now(),
  };
  await database.mockInterviews.add(interview);
  return interview;
}

export async function updateMockInterviewLabel(
  id: string,
  label: string,
  database: InterviewPrepDatabase = db,
): Promise<void> {
  await database.mockInterviews.update(id, { label: label.trim() || undefined });
}

export async function updateMockInterviewNotes(
  id: string,
  notes: string,
  database: InterviewPrepDatabase = db,
): Promise<void> {
  await database.mockInterviews.update(id, { notes: notes.trim() || undefined });
}

export async function updateMockInterviewTranscript(
  id: string,
  transcript: string,
  database: InterviewPrepDatabase = db,
): Promise<void> {
  await database.mockInterviews.update(id, { transcript: transcript.trim() || undefined });
}

export async function toggleMockInterviewStar(
  id: string,
  database: InterviewPrepDatabase = db,
): Promise<boolean> {
  const existing = await database.mockInterviews.get(id);
  if (!existing) return false;
  const next = !existing.starred;
  await database.mockInterviews.update(id, { starred: next });
  return next;
}

export async function deleteMockInterviews(
  ids: string[],
  database: InterviewPrepDatabase = db,
): Promise<void> {
  if (ids.length === 0) return;
  await database.mockInterviews.bulkDelete(ids);
}
