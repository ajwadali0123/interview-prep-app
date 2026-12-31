import { describe, expect, it } from 'vitest';
import { parseQuestionBundle, serializeQuestionBundle } from '../lib/questionArchive';
import type { InterviewResponse, Question } from '../types';

describe('questionArchive', () => {
  it('serializes and parses a question with all its responses, labels, stars, and transcripts', async () => {
    const question: Question = {
      id: 'q-1',
      title: 'Tell me about a conflict',
      hasVideo: false,
      mediaBlob: new Blob(['question-audio-bytes'], { type: 'audio/webm' }),
      mimeType: 'audio/webm',
      durationMs: 6500,
      createdAt: 1735500000000,
    };

    const responses: InterviewResponse[] = [
      {
        id: 'r-1',
        questionId: 'q-1',
        label: 'Strong STAR take',
        notes: 'Good energy, tighten intro.',
        transcript: 'First, I listened to both sides and aligned on metrics.',
        hasVideo: true,
        mediaBlob: new Blob(['response-video-bytes'], { type: 'video/webm' }),
        mimeType: 'video/webm',
        durationMs: 14000,
        starred: true,
        createdAt: 1735500100000,
      },
    ];

    const bundle = await serializeQuestionBundle(question, responses);
    const json = JSON.stringify(bundle);
    const parsed = parseQuestionBundle(json);

    expect(parsed.question.title).toBe('Tell me about a conflict');
    expect(parsed.question.hasVideo).toBe(false);
    expect(parsed.question.mediaBlob?.size).toBe(question.mediaBlob?.size);

    expect(parsed.responses).toHaveLength(1);
    expect(parsed.responses[0].label).toBe('Strong STAR take');
    expect(parsed.responses[0].notes).toBe('Good energy, tighten intro.');
    expect(parsed.responses[0].transcript).toBe(
      'First, I listened to both sides and aligned on metrics.',
    );
    expect(parsed.responses[0].starred).toBe(true);
    expect(parsed.responses[0].hasVideo).toBe(true);
    expect(parsed.responses[0].mediaBlob?.size).toBe(responses[0].mediaBlob?.size);
  });

  it('throws on invalid bundle JSON', () => {
    expect(() => parseQuestionBundle('{"version": 999}')).toThrow('Invalid question export file.');
  });
});
