import type { InterviewResponse, MockInterview, Question } from '../types';
import { resolveMediaBlob } from './mediaSource';

export interface ExportedQuestionBundle {
  version: 1;
  exportedAt: number;
  question: {
    title: string;
    hasVideo: boolean;
    mimeType: string;
    durationMs: number;
    createdAt: number;
    mediaBase64: string;
  };
  responses: Array<{
    label?: string;
    notes?: string;
    transcript?: string;
    hasVideo: boolean;
    mimeType: string;
    durationMs: number;
    starred: boolean;
    createdAt: number;
    mediaBase64: string;
  }>;
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export async function serializeQuestionBundle(
  question: Question,
  responses: InterviewResponse[],
): Promise<ExportedQuestionBundle> {
  const questionMediaBase64 = await blobToBase64(await resolveMediaBlob(question));
  const serializedResponses = await Promise.all(
    responses.map(async (r) => ({
      label: r.label,
      notes: r.notes,
      transcript: r.transcript,
      hasVideo: r.hasVideo,
      mimeType: r.mimeType,
      durationMs: r.durationMs,
      starred: r.starred,
      createdAt: r.createdAt,
      mediaBase64: await blobToBase64(await resolveMediaBlob(r)),
    })),
  );

  return {
    version: 1,
    exportedAt: Date.now(),
    question: {
      title: question.title,
      hasVideo: question.hasVideo,
      mimeType: question.mimeType,
      durationMs: question.durationMs,
      createdAt: question.createdAt,
      mediaBase64: questionMediaBase64,
    },
    responses: serializedResponses,
  };
}

export function parseQuestionBundle(jsonText: string): {
  question: Omit<Question, 'id' | 'createdAt'> & { createdAt?: number };
  responses: Array<Omit<InterviewResponse, 'id' | 'questionId' | 'createdAt' | 'starred'> & {
    starred: boolean;
    createdAt?: number;
  }>;
} {
  const parsed = JSON.parse(jsonText) as Partial<ExportedQuestionBundle>;
  if (
    !parsed ||
    parsed.version !== 1 ||
    !parsed.question ||
    typeof parsed.question.title !== 'string' ||
    typeof parsed.question.mediaBase64 !== 'string' ||
    !Array.isArray(parsed.responses)
  ) {
    throw new Error('Invalid question export file.');
  }

  const q = parsed.question;
  const question = {
    title: q.title,
    hasVideo: Boolean(q.hasVideo),
    mimeType: q.mimeType || (q.hasVideo ? 'video/webm' : 'audio/webm'),
    durationMs: Number.isFinite(q.durationMs) ? q.durationMs : 0,
    createdAt: Number.isFinite(q.createdAt) ? q.createdAt : Date.now(),
    mediaBlob: base64ToBlob(
      q.mediaBase64,
      q.mimeType || (q.hasVideo ? 'video/webm' : 'audio/webm'),
    ),
  };

  const responses = parsed.responses.map((r) => {
    const mime = r.mimeType || (r.hasVideo ? 'video/webm' : 'audio/webm');
    return {
      label: r.label,
      notes: r.notes,
      transcript: r.transcript,
      hasVideo: Boolean(r.hasVideo),
      mimeType: mime,
      durationMs: Number.isFinite(r.durationMs) ? r.durationMs : 0,
      starred: Boolean(r.starred),
      createdAt: Number.isFinite(r.createdAt) ? r.createdAt : Date.now(),
      mediaBlob: base64ToBlob(r.mediaBase64, mime),
    };
  });

  return { question, responses };
}

export function triggerBundleDownload(filename: string, bundle: unknown): void {
  const json = JSON.stringify(bundle, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export async function serializeFullLibraryBackup(
  questions: Question[],
  responses: InterviewResponse[],
  mockInterviews: MockInterview[],
) {
  return {
    version: 1,
    exportedAt: Date.now(),
    questions: await Promise.all(
      questions.map(async (q) => ({
        id: q.id,
        title: q.title,
        hasVideo: q.hasVideo,
        mimeType: q.mimeType,
        durationMs: q.durationMs,
        createdAt: q.createdAt,
        mediaBase64: await blobToBase64(await resolveMediaBlob(q)),
      })),
    ),
    responses: await Promise.all(
      responses.map(async (r) => ({
        id: r.id,
        questionId: r.questionId,
        label: r.label,
        notes: r.notes,
        transcript: r.transcript,
        hasVideo: r.hasVideo,
        mimeType: r.mimeType,
        durationMs: r.durationMs,
        starred: r.starred,
        createdAt: r.createdAt,
        mediaBase64: await blobToBase64(await resolveMediaBlob(r)),
      })),
    ),
    mockInterviews: await Promise.all(
      mockInterviews.map(async (m) => ({
        id: m.id,
        label: m.label,
        questionIds: m.questionIds,
        questionTitles: m.questionTitles,
        notes: m.notes,
        transcript: m.transcript,
        hasVideo: m.hasVideo,
        mimeType: m.mimeType,
        durationMs: m.durationMs,
        starred: m.starred,
        createdAt: m.createdAt,
        mediaBase64: await blobToBase64(await resolveMediaBlob(m)),
      })),
    ),
  };
}
