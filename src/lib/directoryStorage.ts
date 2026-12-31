import type { InterviewResponse, MockInterview, Question } from '../types';
import type {
  LibraryIndex,
  StoredMockInterviewMeta,
  StoredQuestionMeta,
  StoredResponseMeta,
} from '../types/electron';
import { buildElectronMediaUrl, resolveMediaBlob, type MediaBacked } from './mediaSource';

export type DirectoryTarget =
  | { kind: 'electron'; path: string }
  | { kind: 'web'; handle: FileSystemDirectoryHandle };

interface WebShowDirectoryPicker {
  (options?: { mode?: 'read' | 'readwrite' }): Promise<FileSystemDirectoryHandle>;
}

function getWebDirectoryPicker(): WebShowDirectoryPicker | undefined {
  return (window as unknown as { showDirectoryPicker?: WebShowDirectoryPicker })
    .showDirectoryPicker;
}

export function isLocalDirectorySupported(): boolean {
  return Boolean(window.electronFS || getWebDirectoryPicker());
}

export async function pickLocalDirectory(): Promise<DirectoryTarget | null> {
  if (window.electronFS) {
    const selectedPath = await window.electronFS.pickDirectory();
    return selectedPath ? { kind: 'electron', path: selectedPath } : null;
  }

  const picker = getWebDirectoryPicker();
  if (!picker) return null;

  const handle = await picker({ mode: 'readwrite' });
  return { kind: 'web', handle };
}

function extensionFromMime(mimeType: string): string {
  if (mimeType.includes('mp4')) return 'mp4';
  if (mimeType.includes('ogg')) return 'ogg';
  return 'webm';
}

async function readWebMediaFile(
  dirHandle: FileSystemDirectoryHandle,
  fileName: string,
): Promise<File> {
  const mediaDir = await dirHandle.getDirectoryHandle('media');
  const fileHandle = await mediaDir.getFileHandle(fileName);
  return fileHandle.getFile();
}

async function writeWebMediaFile(
  dirHandle: FileSystemDirectoryHandle,
  fileName: string,
  bytes: Uint8Array,
): Promise<void> {
  const mediaDir = await dirHandle.getDirectoryHandle('media', { create: true });
  const fileHandle = await mediaDir.getFileHandle(fileName, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(new Blob([bytes.buffer as ArrayBuffer]));
  await writable.close();
}

async function saveIndex(target: DirectoryTarget, index: LibraryIndex): Promise<void> {
  if (target.kind === 'electron') {
    await window.electronFS!.saveLibraryIndex(target.path, index);
    return;
  }
  const fileHandle = await target.handle.getFileHandle('library.json', { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(JSON.stringify(index, null, 2));
  await writable.close();
}

async function saveMedia(
  target: DirectoryTarget,
  fileName: string,
  media: Blob | MediaBacked,
): Promise<void> {
  const blob = media instanceof Blob ? media : await resolveMediaBlob(media);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (target.kind === 'electron') {
    await window.electronFS!.saveMediaFile(target.path, fileName, bytes);
    return;
  }
  await writeWebMediaFile(target.handle, fileName, bytes);
}

async function deleteMedia(target: DirectoryTarget, fileNames: string[]): Promise<void> {
  if (fileNames.length === 0) return;
  if (target.kind === 'electron') {
    await window.electronFS!.deleteMediaFiles(target.path, fileNames);
    return;
  }
  try {
    const mediaDir = await target.handle.getDirectoryHandle('media');
    for (const fileName of fileNames) {
      try {
        await mediaDir.removeEntry(fileName);
      } catch {
        // Ignore missing files
      }
    }
  } catch {
    // media/ folder may not exist yet
  }
}

function buildElectronLazyMedia(
  dirPath: string,
  fileName: string,
  mimeType: string,
): Pick<Question, 'mediaUrl' | 'loadMediaBlob'> {
  return {
    mediaUrl: buildElectronMediaUrl(dirPath, fileName),
    loadMediaBlob: async () => {
      const electronFS = window.electronFS;
      if (!electronFS?.readMediaFile) {
        throw new Error('Electron readMediaFile bridge unavailable');
      }
      const bytes = await electronFS.readMediaFile(dirPath, fileName);
      return new Blob([bytes.buffer as ArrayBuffer], { type: mimeType });
    },
  };
}

export async function loadDirectoryLibrary(target: DirectoryTarget): Promise<{
  questions: Question[];
  responses: InterviewResponse[];
  mockInterviews: MockInterview[];
  index: LibraryIndex;
}> {
  if (target.kind === 'electron') {
    const electronFS = window.electronFS!;
    if (!electronFS.loadLibraryIndex) {
      const loaded = await electronFS.loadLibrary(target.path);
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
      const mockInterviews: MockInterview[] = (loaded.mockInterviews ?? []).map(
        ({ bytes, fileName: _f, ...meta }) => ({
          ...meta,
          mediaBlob: new Blob([bytes.buffer as ArrayBuffer], { type: meta.mimeType }),
        }),
      );
      const fallbackIndex: LibraryIndex = {
        questions: loaded.questions.map(({ bytes: _b, ...meta }) => meta),
        responses: loaded.responses.map(({ bytes: _b, ...meta }) => meta),
        mockInterviews: (loaded.mockInterviews ?? []).map(({ bytes: _b, ...meta }) => meta),
      };
      return {
        questions: questions.sort((a, b) => a.createdAt - b.createdAt),
        responses: responses.sort((a, b) => b.createdAt - a.createdAt),
        mockInterviews: mockInterviews.sort((a, b) => b.createdAt - a.createdAt),
        index: fallbackIndex,
      };
    }

    const parsed = await electronFS.loadLibraryIndex(target.path);
    const index: LibraryIndex = {
      questions: Array.isArray(parsed.questions) ? parsed.questions : [],
      responses: Array.isArray(parsed.responses) ? parsed.responses : [],
      mockInterviews: Array.isArray(parsed.mockInterviews) ? parsed.mockInterviews : [],
    };

    const questions: Question[] = index.questions.map((q) => ({
      id: q.id,
      title: q.title,
      hasVideo: q.hasVideo,
      mimeType: q.mimeType,
      durationMs: q.durationMs,
      createdAt: q.createdAt,
      ...buildElectronLazyMedia(target.path, q.fileName, q.mimeType),
    }));

    const responses: InterviewResponse[] = index.responses.map((r) => ({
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
      ...buildElectronLazyMedia(target.path, r.fileName, r.mimeType),
    }));

    const mockInterviews: MockInterview[] = (index.mockInterviews ?? []).map((m) => ({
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
      ...buildElectronLazyMedia(target.path, m.fileName, m.mimeType),
    }));

    return {
      questions: questions.sort((a, b) => a.createdAt - b.createdAt),
      responses: responses.sort((a, b) => b.createdAt - a.createdAt),
      mockInterviews: mockInterviews.sort((a, b) => b.createdAt - a.createdAt),
      index,
    };
  }

  let index: LibraryIndex = { questions: [], responses: [], mockInterviews: [] };
  try {
    const indexFileHandle = await target.handle.getFileHandle('library.json');
    const file = await indexFileHandle.getFile();
    const parsed = JSON.parse(await file.text()) as Partial<LibraryIndex>;
    index = {
      questions: Array.isArray(parsed.questions) ? parsed.questions : [],
      responses: Array.isArray(parsed.responses) ? parsed.responses : [],
      mockInterviews: Array.isArray(parsed.mockInterviews) ? parsed.mockInterviews : [],
    };
  } catch {
    // Fresh directory with no library.json yet
  }

  const questions: Question[] = [];
  const validQuestionMeta: StoredQuestionMeta[] = [];
  for (const q of index.questions) {
    try {
      const mediaFile = await readWebMediaFile(target.handle, q.fileName);
      validQuestionMeta.push(q);
      questions.push({
        id: q.id,
        title: q.title,
        hasVideo: q.hasVideo,
        mimeType: q.mimeType,
        durationMs: q.durationMs,
        createdAt: q.createdAt,
        mediaBlob: mediaFile,
      });
    } catch {
      // Skip missing file
    }
  }

  const responses: InterviewResponse[] = [];
  const validResponseMeta: StoredResponseMeta[] = [];
  for (const r of index.responses) {
    try {
      const mediaFile = await readWebMediaFile(target.handle, r.fileName);
      validResponseMeta.push(r);
      responses.push({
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
        mediaBlob: mediaFile,
      });
    } catch {
      // Skip missing file
    }
  }

  const mockInterviews: MockInterview[] = [];
  const validMockMeta: StoredMockInterviewMeta[] = [];
  for (const m of index.mockInterviews ?? []) {
    try {
      const mediaFile = await readWebMediaFile(target.handle, m.fileName);
      validMockMeta.push(m);
      mockInterviews.push({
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
        mediaBlob: mediaFile,
      });
    } catch {
      // Skip missing file
    }
  }

  return {
    questions: questions.sort((a, b) => a.createdAt - b.createdAt),
    responses: responses.sort((a, b) => b.createdAt - a.createdAt),
    mockInterviews: mockInterviews.sort((a, b) => b.createdAt - a.createdAt),
    index: {
      questions: validQuestionMeta,
      responses: validResponseMeta,
      mockInterviews: validMockMeta,
    },
  };
}

export async function createDirectoryQuestion(
  target: DirectoryTarget,
  index: LibraryIndex,
  input: Omit<Question, 'id' | 'createdAt'>,
): Promise<{ question: Question; nextIndex: LibraryIndex }> {
  const id = crypto.randomUUID();
  const createdAt = Date.now();
  const title = input.title.trim() || 'Untitled Question';
  const fileName = `q_${id}.${extensionFromMime(input.mimeType)}`;

  await saveMedia(target, fileName, input);

  const meta: StoredQuestionMeta = {
    id,
    title,
    hasVideo: input.hasVideo,
    mimeType: input.mimeType,
    durationMs: input.durationMs,
    createdAt,
    fileName,
  };
  const nextIndex: LibraryIndex = {
    ...index,
    questions: [...index.questions, meta],
  };
  await saveIndex(target, nextIndex);

  return {
    question: { ...input, id, title, createdAt },
    nextIndex,
  };
}

export async function renameDirectoryQuestion(
  target: DirectoryTarget,
  index: LibraryIndex,
  id: string,
  title: string,
): Promise<LibraryIndex> {
  const trimmed = title.trim();
  if (!trimmed) return index;
  const nextIndex: LibraryIndex = {
    ...index,
    questions: index.questions.map((q) => (q.id === id ? { ...q, title: trimmed } : q)),
  };
  await saveIndex(target, nextIndex);
  return nextIndex;
}

export async function updateDirectoryQuestionMedia(
  target: DirectoryTarget,
  index: LibraryIndex,
  id: string,
  media: Pick<Question, 'hasVideo' | 'mediaBlob' | 'mimeType' | 'durationMs'> & { title?: string },
): Promise<LibraryIndex> {
  const existing = index.questions.find((q) => q.id === id);
  const newFileName = `q_${id}.${extensionFromMime(media.mimeType)}`;
  await saveMedia(target, newFileName, media);

  if (existing && existing.fileName !== newFileName) {
    await deleteMedia(target, [existing.fileName]);
  }

  const trimmedTitle = media.title?.trim();
  const nextIndex: LibraryIndex = {
    ...index,
    questions: index.questions.map((q) =>
      q.id === id
        ? {
            ...q,
            title: trimmedTitle || q.title,
            hasVideo: media.hasVideo,
            mimeType: media.mimeType,
            durationMs: media.durationMs,
            fileName: newFileName,
          }
        : q,
    ),
  };
  await saveIndex(target, nextIndex);
  return nextIndex;
}

export async function deleteDirectoryQuestion(
  target: DirectoryTarget,
  index: LibraryIndex,
  id: string,
): Promise<LibraryIndex> {
  const questionMeta = index.questions.find((q) => q.id === id);
  const childResponses = index.responses.filter((r) => r.questionId === id);
  const filesToDelete = [
    ...(questionMeta ? [questionMeta.fileName] : []),
    ...childResponses.map((r) => r.fileName),
  ];

  const nextIndex: LibraryIndex = {
    ...index,
    questions: index.questions.filter((q) => q.id !== id),
    responses: index.responses.filter((r) => r.questionId !== id),
  };
  await saveIndex(target, nextIndex);
  await deleteMedia(target, filesToDelete);
  return nextIndex;
}

export async function createDirectoryResponse(
  target: DirectoryTarget,
  index: LibraryIndex,
  input: Omit<InterviewResponse, 'id' | 'createdAt' | 'starred'>,
): Promise<{ response: InterviewResponse; nextIndex: LibraryIndex }> {
  const id = crypto.randomUUID();
  const createdAt = Date.now();
  const trimmedLabel = input.label?.trim() || undefined;
  const trimmedNotes = input.notes?.trim() || undefined;
  const trimmedTranscript = input.transcript?.trim() || undefined;
  const fileName = `r_${id}.${extensionFromMime(input.mimeType)}`;

  await saveMedia(target, fileName, input);

  const meta: StoredResponseMeta = {
    id,
    questionId: input.questionId,
    label: trimmedLabel,
    notes: trimmedNotes,
    transcript: trimmedTranscript,
    hasVideo: input.hasVideo,
    mimeType: input.mimeType,
    durationMs: input.durationMs,
    starred: false,
    createdAt,
    fileName,
  };
  const nextIndex: LibraryIndex = {
    ...index,
    responses: [...index.responses, meta],
  };
  await saveIndex(target, nextIndex);

  return {
    response: {
      ...input,
      id,
      label: trimmedLabel,
      notes: trimmedNotes,
      transcript: trimmedTranscript,
      starred: false,
      createdAt,
    },
    nextIndex,
  };
}

export async function updateDirectoryResponseNotes(
  target: DirectoryTarget,
  index: LibraryIndex,
  id: string,
  notes: string,
): Promise<LibraryIndex> {
  const trimmed = notes.trim() || undefined;
  const nextIndex: LibraryIndex = {
    ...index,
    responses: index.responses.map((r) => (r.id === id ? { ...r, notes: trimmed } : r)),
  };
  await saveIndex(target, nextIndex);
  return nextIndex;
}

export async function renameDirectoryResponse(
  target: DirectoryTarget,
  index: LibraryIndex,
  id: string,
  label: string,
): Promise<LibraryIndex> {
  const trimmed = label.trim() || undefined;
  const nextIndex: LibraryIndex = {
    ...index,
    responses: index.responses.map((r) => (r.id === id ? { ...r, label: trimmed } : r)),
  };
  await saveIndex(target, nextIndex);
  return nextIndex;
}

export async function updateDirectoryResponseTranscript(
  target: DirectoryTarget,
  index: LibraryIndex,
  id: string,
  transcript: string,
): Promise<LibraryIndex> {
  const trimmed = transcript.trim() || undefined;
  const nextIndex: LibraryIndex = {
    ...index,
    responses: index.responses.map((r) => (r.id === id ? { ...r, transcript: trimmed } : r)),
  };
  await saveIndex(target, nextIndex);
  return nextIndex;
}

export async function toggleDirectoryResponseStar(
  target: DirectoryTarget,
  index: LibraryIndex,
  id: string,
): Promise<LibraryIndex> {
  const nextIndex: LibraryIndex = {
    ...index,
    responses: index.responses.map((r) => (r.id === id ? { ...r, starred: !r.starred } : r)),
  };
  await saveIndex(target, nextIndex);
  return nextIndex;
}

export async function deleteDirectoryResponses(
  target: DirectoryTarget,
  index: LibraryIndex,
  ids: string[],
): Promise<LibraryIndex> {
  if (ids.length === 0) return index;
  const idSet = new Set(ids);
  const filesToDelete = index.responses
    .filter((r) => idSet.has(r.id))
    .map((r) => r.fileName);

  const nextIndex: LibraryIndex = {
    ...index,
    responses: index.responses.filter((r) => !idSet.has(r.id)),
  };
  await saveIndex(target, nextIndex);
  await deleteMedia(target, filesToDelete);
  return nextIndex;
}

export async function copyDefaultRecordingsToDirectory(
  target: DirectoryTarget,
  defaults: {
    questions: Question[];
    responses: InterviewResponse[];
    index: LibraryIndex;
  },
): Promise<LibraryIndex> {
  const existing = await loadDirectoryLibrary(target);
  const existingQuestionIds = new Set(existing.index.questions.map((q) => q.id));
  const existingResponseIds = new Set(existing.index.responses.map((r) => r.id));

  const mergedQuestions = [...existing.index.questions];
  for (const qMeta of defaults.index.questions) {
    if (existingQuestionIds.has(qMeta.id)) continue;
    const q = defaults.questions.find((item) => item.id === qMeta.id);
    if (!q) continue;
    await saveMedia(target, qMeta.fileName, q);
    mergedQuestions.push(qMeta);
  }

  const mergedResponses = [...existing.index.responses];
  for (const rMeta of defaults.index.responses) {
    if (existingResponseIds.has(rMeta.id)) continue;
    const r = defaults.responses.find((item) => item.id === rMeta.id);
    if (!r) continue;
    await saveMedia(target, rMeta.fileName, r);
    mergedResponses.push(rMeta);
  }

  const nextIndex: LibraryIndex = {
    questions: mergedQuestions,
    responses: mergedResponses,
    mockInterviews: existing.index.mockInterviews ?? [],
  };
  await saveIndex(target, nextIndex);
  return nextIndex;
}

export async function createDirectoryMockInterview(
  target: DirectoryTarget,
  index: LibraryIndex,
  input: Omit<MockInterview, 'id' | 'createdAt' | 'starred'>,
): Promise<{ interview: MockInterview; nextIndex: LibraryIndex }> {
  const id = crypto.randomUUID();
  const createdAt = Date.now();
  const trimmedLabel = input.label?.trim() || undefined;
  const trimmedNotes = input.notes?.trim() || undefined;
  const trimmedTranscript = input.transcript?.trim() || undefined;
  const fileName = `mi_${id}.${extensionFromMime(input.mimeType)}`;

  await saveMedia(target, fileName, input);

  const meta: StoredMockInterviewMeta = {
    id,
    label: trimmedLabel,
    questionIds: input.questionIds,
    questionTitles: input.questionTitles,
    notes: trimmedNotes,
    transcript: trimmedTranscript,
    hasVideo: input.hasVideo,
    mimeType: input.mimeType,
    durationMs: input.durationMs,
    starred: false,
    createdAt,
    fileName,
  };
  const nextIndex: LibraryIndex = {
    ...index,
    mockInterviews: [...(index.mockInterviews ?? []), meta],
  };
  await saveIndex(target, nextIndex);

  return {
    interview: {
      ...input,
      id,
      label: trimmedLabel,
      notes: trimmedNotes,
      transcript: trimmedTranscript,
      starred: false,
      createdAt,
    },
    nextIndex,
  };
}

export async function updateDirectoryMockInterview(
  target: DirectoryTarget,
  index: LibraryIndex,
  id: string,
  patch: Partial<Pick<MockInterview, 'label' | 'notes' | 'transcript' | 'starred'>>,
): Promise<LibraryIndex> {
  const nextIndex: LibraryIndex = {
    ...index,
    mockInterviews: (index.mockInterviews ?? []).map((m) =>
      m.id === id ? { ...m, ...patch } : m,
    ),
  };
  await saveIndex(target, nextIndex);
  return nextIndex;
}

export async function deleteDirectoryMockInterviews(
  target: DirectoryTarget,
  index: LibraryIndex,
  ids: string[],
): Promise<LibraryIndex> {
  if (ids.length === 0) return index;
  const idSet = new Set(ids);
  const filesToDelete = (index.mockInterviews ?? [])
    .filter((m) => idSet.has(m.id))
    .map((m) => m.fileName);

  const nextIndex: LibraryIndex = {
    ...index,
    mockInterviews: (index.mockInterviews ?? []).filter((m) => !idSet.has(m.id)),
  };
  await saveIndex(target, nextIndex);
  await deleteMedia(target, filesToDelete);
  return nextIndex;
}

export async function exportAllLibraryToTarget(
  destTarget: DirectoryTarget,
  source: {
    electronSourceDir?: string;
    questions: Question[];
    responses: InterviewResponse[];
    mockInterviews: MockInterview[];
  },
): Promise<{
  questionCount: number;
  responseCount: number;
  mockInterviewCount: number;
}> {
  if (
    destTarget.kind === 'electron' &&
    source.electronSourceDir &&
    window.electronFS?.exportDirectory
  ) {
    await window.electronFS.exportDirectory(source.electronSourceDir, destTarget.path);
    return {
      questionCount: source.questions.length,
      responseCount: source.responses.length,
      mockInterviewCount: source.mockInterviews.length,
    };
  }

  const questionMeta: StoredQuestionMeta[] = [];
  for (const q of source.questions) {
    const fileName = `q_${q.id}.${extensionFromMime(q.mimeType)}`;
    await saveMedia(destTarget, fileName, q);
    questionMeta.push({
      id: q.id,
      title: q.title,
      hasVideo: q.hasVideo,
      mimeType: q.mimeType,
      durationMs: q.durationMs,
      createdAt: q.createdAt,
      fileName,
    });
  }

  const responseMeta: StoredResponseMeta[] = [];
  for (const r of source.responses) {
    const fileName = `r_${r.id}.${extensionFromMime(r.mimeType)}`;
    await saveMedia(destTarget, fileName, r);
    responseMeta.push({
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
      fileName,
    });
  }

  const mockMeta: StoredMockInterviewMeta[] = [];
  for (const m of source.mockInterviews) {
    const fileName = `mi_${m.id}.${extensionFromMime(m.mimeType)}`;
    await saveMedia(destTarget, fileName, m);
    mockMeta.push({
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
      fileName,
    });
  }

  await saveIndex(destTarget, {
    questions: questionMeta,
    responses: responseMeta,
    mockInterviews: mockMeta,
  });

  return {
    questionCount: questionMeta.length,
    responseCount: responseMeta.length,
    mockInterviewCount: mockMeta.length,
  };
}
