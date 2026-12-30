import { beforeEach, describe, expect, it } from 'vitest';
import {
  InterviewPrepDatabase,
  createQuestion,
  createResponse,
  deleteQuestion,
  deleteResponses,
  getResponsesSortedByDate,
  toggleResponseStar,
  updateQuestionMedia,
  updateQuestionTitle,
  updateResponseLabel,
} from '../db/database';

describe('InterviewPrepDatabase', () => {
  let testDb: InterviewPrepDatabase;

  beforeEach(() => {
    testDb = new InterviewPrepDatabase(`TestDB_${crypto.randomUUID()}`);
  });

  it('creates, renames, and deletes a question with cascading response deletion', async () => {
    const q = await createQuestion(
      {
        title: 'Tell me about yourself',
        hasVideo: false,
        mediaBlob: new Blob(['audio'], { type: 'audio/webm' }),
        mimeType: 'audio/webm',
        durationMs: 5000,
      },
      testDb,
    );

    expect(q.title).toBe('Tell me about yourself');
    await updateQuestionTitle(q.id, 'Updated Elevator Pitch', testDb);

    const updated = await testDb.questions.get(q.id);
    expect(updated?.title).toBe('Updated Elevator Pitch');

    await createResponse(
      {
        questionId: q.id,
        hasVideo: true,
        mediaBlob: new Blob(['video'], { type: 'video/webm' }),
        mimeType: 'video/webm',
        durationMs: 12000,
      },
      testDb,
    );

    expect(await testDb.responses.where('questionId').equals(q.id).count()).toBe(1);

    await deleteQuestion(q.id, testDb);
    expect(await testDb.questions.get(q.id)).toBeUndefined();
    expect(await testDb.responses.where('questionId').equals(q.id).count()).toBe(0);
  });

  it('sorts responses by date descending, toggles star, and bulk deletes', async () => {
    const q = await createQuestion(
      {
        title: 'System Design',
        hasVideo: false,
        mediaBlob: new Blob(['q'], { type: 'audio/webm' }),
        mimeType: 'audio/webm',
        durationMs: 3000,
      },
      testDb,
    );

    const r1 = await createResponse(
      {
        questionId: q.id,
        hasVideo: true,
        mediaBlob: new Blob(['r1'], { type: 'video/webm' }),
        mimeType: 'video/webm',
        durationMs: 4000,
      },
      testDb,
    );
    // Ensure distinct timestamps
    await testDb.responses.update(r1.id, { createdAt: 1000 });

    const r2 = await createResponse(
      {
        questionId: q.id,
        hasVideo: true,
        mediaBlob: new Blob(['r2'], { type: 'video/webm' }),
        mimeType: 'video/webm',
        durationMs: 6000,
      },
      testDb,
    );
    await testDb.responses.update(r2.id, { createdAt: 2000 });

    const sorted = await getResponsesSortedByDate(q.id, testDb);
    expect(sorted.map((r) => r.id)).toEqual([r2.id, r1.id]);

    const starredNow = await toggleResponseStar(r2.id, testDb);
    expect(starredNow).toBe(true);

    await updateResponseLabel(r2.id, 'Best Architecture Take', testDb);
    expect((await testDb.responses.get(r2.id))?.label).toBe('Best Architecture Take');

    await deleteResponses([r1.id], testDb);
    const remaining = await getResponsesSortedByDate(q.id, testDb);
    expect(remaining.map((r) => r.id)).toEqual([r2.id]);

    // Re-recording question updates media & title while preserving responses
    await updateQuestionMedia(
      q.id,
      {
        title: 'System Design v2',
        hasVideo: true,
        mediaBlob: new Blob(['q2'], { type: 'video/webm' }),
        mimeType: 'video/webm',
        durationMs: 9000,
      },
      testDb,
    );
    const updatedQ = await testDb.questions.get(q.id);
    expect(updatedQ?.title).toBe('System Design v2');
    expect(updatedQ?.hasVideo).toBe(true);
    expect(await testDb.responses.where('questionId').equals(q.id).count()).toBe(1);
  });
});
