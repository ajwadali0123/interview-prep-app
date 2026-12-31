import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createMockInterview,
  createQuestion,
  createResponse,
  db,
  deleteMockInterviews,
  deleteQuestion,
  deleteResponses,
  toggleMockInterviewStar,
  toggleResponseStar,
  updateMockInterviewLabel,
  updateMockInterviewNotes,
  updateMockInterviewTranscript,
  updateQuestionMedia,
  updateQuestionTitle,
  updateResponseLabel,
  updateResponseNotes,
  updateResponseTranscript,
} from '../db/database';
import { seedNewDefaultRecordingsToDb } from '../lib/defaultRecordings';
import {
  createDirectoryMockInterview,
  createDirectoryQuestion,
  createDirectoryResponse,
  deleteDirectoryMockInterviews,
  deleteDirectoryQuestion,
  deleteDirectoryResponses,
  loadDirectoryLibrary,
  renameDirectoryQuestion,
  renameDirectoryResponse,
  toggleDirectoryResponseStar,
  updateDirectoryMockInterview,
  updateDirectoryQuestionMedia,
  updateDirectoryResponseNotes,
  updateDirectoryResponseTranscript,
  type DirectoryTarget,
} from '../lib/directoryStorage';
import { parseQuestionBundle } from '../lib/questionArchive';
import { useAppStore } from '../store/useAppStore';
import type { InterviewResponse, MockInterview, Question } from '../types';
import type { LibraryIndex } from '../types/electron';

const EMPTY_INDEX: LibraryIndex = { questions: [], responses: [], mockInterviews: [] };

export function useInterviewLibrary(activeQuestionId: string | null) {
  const storageDirectoryPath = useAppStore((s) => s.storageDirectoryPath);
  const webDirectoryHandle = useAppStore((s) => s.webDirectoryHandle);
  const seededDefaultIds = useAppStore((s) => s.seededDefaultIds);
  const addSeededDefaultIds = useAppStore((s) => s.addSeededDefaultIds);
  const setDefaultRecordingsSeeded = useAppStore((s) => s.setDefaultRecordingsSeeded);

  const directoryTarget: DirectoryTarget | null = useMemo(() => {
    if (typeof window !== 'undefined' && window.electronFS && storageDirectoryPath) {
      return { kind: 'electron', path: storageDirectoryPath };
    }
    if (webDirectoryHandle) {
      return { kind: 'web', handle: webDirectoryHandle };
    }
    return null;
  }, [storageDirectoryPath, webDirectoryHandle]);

  const [dirQuestions, setDirQuestions] = useState<Question[]>([]);
  const [dirResponses, setDirResponses] = useState<InterviewResponse[]>([]);
  const [dirMockInterviews, setDirMockInterviews] = useState<MockInterview[]>([]);
  const [libraryError, setLibraryError] = useState<string | null>(null);

  // Ref + sequential write queue prevent stale closures (e.g. background transcription)
  // from overwriting newer entries in library.json.
  const dirIndexRef = useRef<LibraryIndex>(EMPTY_INDEX);
  const writeQueueRef = useRef<Promise<void>>(Promise.resolve());

  const enqueueDirWrite = useCallback(<T>(task: () => Promise<T>): Promise<T> => {
    const run = writeQueueRef.current.then(task, task);
    writeQueueRef.current = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }, []);

  const reloadDirectory = useCallback(async () => {
    if (!directoryTarget) return;
    setLibraryError(null);
    try {
      const loaded = await loadDirectoryLibrary(directoryTarget);
      dirIndexRef.current = loaded.index;
      setDirQuestions(loaded.questions);
      setDirResponses(loaded.responses);
      setDirMockInterviews(loaded.mockInterviews);
    } catch (err) {
      setLibraryError(
        err instanceof Error ? err.message : 'Failed to load recordings from selected folder.',
      );
    }
  }, [directoryTarget]);

  useEffect(() => {
    if (directoryTarget) {
      void reloadDirectory();
    } else {
      dirIndexRef.current = EMPTY_INDEX;
      setDirQuestions([]);
      setDirResponses([]);
      setDirMockInterviews([]);
      setLibraryError(null);
    }
  }, [directoryTarget, reloadDirectory]);

  useEffect(() => {
    if (directoryTarget) return;
    let cancelled = false;
    void seedNewDefaultRecordingsToDb(db, seededDefaultIds)
      .then((newlyAddedIds) => {
        if (!cancelled && newlyAddedIds.length > 0) {
          addSeededDefaultIds(newlyAddedIds);
          setDefaultRecordingsSeeded(true);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [directoryTarget, seededDefaultIds, addSeededDefaultIds, setDefaultRecordingsSeeded]);

  const idbQuestions =
    useLiveQuery(
      () =>
        directoryTarget
          ? Promise.resolve([] as Question[])
          : db.questions.orderBy('createdAt').toArray(),
      [directoryTarget],
    ) ?? [];

  const questions = directoryTarget ? dirQuestions : idbQuestions;
  const resolvedQuestionId =
    questions.find((q) => q.id === activeQuestionId)?.id ?? questions[0]?.id ?? null;

  const idbResponses =
    useLiveQuery(async () => {
      if (directoryTarget || !resolvedQuestionId) return [] as InterviewResponse[];
      const items = await db.responses.where('questionId').equals(resolvedQuestionId).toArray();
      return items.sort((a, b) => b.createdAt - a.createdAt);
    }, [directoryTarget, resolvedQuestionId]) ?? [];

  const responses = useMemo(() => {
    if (!directoryTarget) return idbResponses;
    if (!resolvedQuestionId) return [];
    return dirResponses
      .filter((r) => r.questionId === resolvedQuestionId)
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [directoryTarget, idbResponses, dirResponses, resolvedQuestionId]);

  const idbMockInterviews =
    useLiveQuery(async () => {
      if (directoryTarget) return [] as MockInterview[];
      const items = await db.mockInterviews.toArray();
      return items.sort((a, b) => b.createdAt - a.createdAt);
    }, [directoryTarget]) ?? [];

  const mockInterviews = useMemo(() => {
    if (!directoryTarget) return idbMockInterviews;
    return [...dirMockInterviews].sort((a, b) => b.createdAt - a.createdAt);
  }, [directoryTarget, idbMockInterviews, dirMockInterviews]);

  const addQuestion = useCallback(
    async (input: Omit<Question, 'id' | 'createdAt'>): Promise<Question> => {
      if (!directoryTarget) {
        return createQuestion(input);
      }
      return enqueueDirWrite(async () => {
        const { question, nextIndex } = await createDirectoryQuestion(
          directoryTarget,
          dirIndexRef.current,
          input,
        );
        dirIndexRef.current = nextIndex;
        setDirQuestions((prev) => [...prev, question]);
        return question;
      });
    },
    [directoryTarget, enqueueDirWrite],
  );

  const renameQuestion = useCallback(
    async (id: string, title: string): Promise<void> => {
      if (!directoryTarget) {
        await updateQuestionTitle(id, title);
        return;
      }
      await enqueueDirWrite(async () => {
        const nextIndex = await renameDirectoryQuestion(
          directoryTarget,
          dirIndexRef.current,
          id,
          title,
        );
        dirIndexRef.current = nextIndex;
        const trimmed = title.trim();
        if (trimmed) {
          setDirQuestions((prev) => prev.map((q) => (q.id === id ? { ...q, title: trimmed } : q)));
        }
      });
    },
    [directoryTarget, enqueueDirWrite],
  );

  const replaceQuestionMedia = useCallback(
    async (
      id: string,
      media: Pick<Question, 'hasVideo' | 'mediaBlob' | 'mimeType' | 'durationMs'> & {
        title?: string;
      },
    ): Promise<void> => {
      if (!directoryTarget) {
        await updateQuestionMedia(id, media);
        return;
      }
      await enqueueDirWrite(async () => {
        const nextIndex = await updateDirectoryQuestionMedia(
          directoryTarget,
          dirIndexRef.current,
          id,
          media,
        );
        dirIndexRef.current = nextIndex;
        const trimmedTitle = media.title?.trim();
        setDirQuestions((prev) =>
          prev.map((q) =>
            q.id === id
              ? {
                  ...q,
                  title: trimmedTitle || q.title,
                  hasVideo: media.hasVideo,
                  mediaBlob: media.mediaBlob,
                  mimeType: media.mimeType,
                  durationMs: media.durationMs,
                }
              : q,
          ),
        );
      });
    },
    [directoryTarget, enqueueDirWrite],
  );

  const removeQuestion = useCallback(
    async (id: string): Promise<void> => {
      if (!directoryTarget) {
        await deleteQuestion(id);
        return;
      }
      await enqueueDirWrite(async () => {
        const nextIndex = await deleteDirectoryQuestion(directoryTarget, dirIndexRef.current, id);
        dirIndexRef.current = nextIndex;
        setDirQuestions((prev) => prev.filter((q) => q.id !== id));
        setDirResponses((prev) => prev.filter((r) => r.questionId !== id));
      });
    },
    [directoryTarget, enqueueDirWrite],
  );

  const addResponse = useCallback(
    async (
      input: Omit<InterviewResponse, 'id' | 'createdAt' | 'starred'>,
    ): Promise<InterviewResponse> => {
      if (!directoryTarget) {
        return createResponse(input);
      }
      return enqueueDirWrite(async () => {
        const { response, nextIndex } = await createDirectoryResponse(
          directoryTarget,
          dirIndexRef.current,
          input,
        );
        dirIndexRef.current = nextIndex;
        setDirResponses((prev) => [response, ...prev]);
        return response;
      });
    },
    [directoryTarget, enqueueDirWrite],
  );

  const toggleStar = useCallback(
    async (id: string): Promise<void> => {
      if (!directoryTarget) {
        await toggleResponseStar(id);
        return;
      }
      await enqueueDirWrite(async () => {
        const nextIndex = await toggleDirectoryResponseStar(
          directoryTarget,
          dirIndexRef.current,
          id,
        );
        dirIndexRef.current = nextIndex;
        setDirResponses((prev) =>
          prev.map((r) => (r.id === id ? { ...r, starred: !r.starred } : r)),
        );
      });
    },
    [directoryTarget, enqueueDirWrite],
  );

  const renameResponse = useCallback(
    async (id: string, label: string): Promise<void> => {
      if (!directoryTarget) {
        await updateResponseLabel(id, label);
        return;
      }
      await enqueueDirWrite(async () => {
        const nextIndex = await renameDirectoryResponse(
          directoryTarget,
          dirIndexRef.current,
          id,
          label,
        );
        dirIndexRef.current = nextIndex;
        const trimmed = label.trim() || undefined;
        setDirResponses((prev) => prev.map((r) => (r.id === id ? { ...r, label: trimmed } : r)));
      });
    },
    [directoryTarget, enqueueDirWrite],
  );

  const saveResponseNotes = useCallback(
    async (id: string, notes: string): Promise<void> => {
      if (!directoryTarget) {
        await updateResponseNotes(id, notes);
        return;
      }
      await enqueueDirWrite(async () => {
        const nextIndex = await updateDirectoryResponseNotes(
          directoryTarget,
          dirIndexRef.current,
          id,
          notes,
        );
        dirIndexRef.current = nextIndex;
        const trimmed = notes.trim() || undefined;
        setDirResponses((prev) => prev.map((r) => (r.id === id ? { ...r, notes: trimmed } : r)));
      });
    },
    [directoryTarget, enqueueDirWrite],
  );

  const saveResponseTranscript = useCallback(
    async (id: string, transcript: string): Promise<void> => {
      if (!directoryTarget) {
        await updateResponseTranscript(id, transcript);
        return;
      }
      await enqueueDirWrite(async () => {
        const nextIndex = await updateDirectoryResponseTranscript(
          directoryTarget,
          dirIndexRef.current,
          id,
          transcript,
        );
        dirIndexRef.current = nextIndex;
        const trimmed = transcript.trim() || undefined;
        setDirResponses((prev) =>
          prev.map((r) => (r.id === id ? { ...r, transcript: trimmed } : r)),
        );
      });
    },
    [directoryTarget, enqueueDirWrite],
  );

  const importQuestionBundle = useCallback(
    async (jsonText: string): Promise<Question> => {
      const parsed = parseQuestionBundle(jsonText);
      const createdQuestion = await addQuestion({
        title: parsed.question.title,
        hasVideo: parsed.question.hasVideo,
        mediaBlob: parsed.question.mediaBlob,
        mimeType: parsed.question.mimeType,
        durationMs: parsed.question.durationMs,
      });

      for (const resp of parsed.responses) {
        const createdResp = await addResponse({
          questionId: createdQuestion.id,
          label: resp.label,
          notes: resp.notes,
          transcript: resp.transcript,
          hasVideo: resp.hasVideo,
          mediaBlob: resp.mediaBlob,
          mimeType: resp.mimeType,
          durationMs: resp.durationMs,
        });
        if (resp.starred) {
          await toggleStar(createdResp.id);
        }
      }

      return createdQuestion;
    },
    [addQuestion, addResponse, toggleStar],
  );

  const removeResponses = useCallback(
    async (ids: string[]): Promise<void> => {
      if (!directoryTarget) {
        await deleteResponses(ids);
        return;
      }
      await enqueueDirWrite(async () => {
        const nextIndex = await deleteDirectoryResponses(
          directoryTarget,
          dirIndexRef.current,
          ids,
        );
        dirIndexRef.current = nextIndex;
        const idSet = new Set(ids);
        setDirResponses((prev) => prev.filter((r) => !idSet.has(r.id)));
      });
    },
    [directoryTarget, enqueueDirWrite],
  );

  const addMockInterview = useCallback(
    async (
      input: Omit<MockInterview, 'id' | 'createdAt' | 'starred'>,
    ): Promise<MockInterview> => {
      if (!directoryTarget) {
        return createMockInterview(input);
      }
      return enqueueDirWrite(async () => {
        const { interview, nextIndex } = await createDirectoryMockInterview(
          directoryTarget,
          dirIndexRef.current,
          input,
        );
        dirIndexRef.current = nextIndex;
        setDirMockInterviews((prev) => [interview, ...prev]);
        return interview;
      });
    },
    [directoryTarget, enqueueDirWrite],
  );

  const renameMockInterview = useCallback(
    async (id: string, label: string): Promise<void> => {
      if (!directoryTarget) {
        await updateMockInterviewLabel(id, label);
        return;
      }
      await enqueueDirWrite(async () => {
        const trimmed = label.trim() || undefined;
        const nextIndex = await updateDirectoryMockInterview(
          directoryTarget,
          dirIndexRef.current,
          id,
          { label: trimmed },
        );
        dirIndexRef.current = nextIndex;
        setDirMockInterviews((prev) =>
          prev.map((m) => (m.id === id ? { ...m, label: trimmed } : m)),
        );
      });
    },
    [directoryTarget, enqueueDirWrite],
  );

  const saveMockInterviewNotes = useCallback(
    async (id: string, notes: string): Promise<void> => {
      if (!directoryTarget) {
        await updateMockInterviewNotes(id, notes);
        return;
      }
      await enqueueDirWrite(async () => {
        const trimmed = notes.trim() || undefined;
        const nextIndex = await updateDirectoryMockInterview(
          directoryTarget,
          dirIndexRef.current,
          id,
          { notes: trimmed },
        );
        dirIndexRef.current = nextIndex;
        setDirMockInterviews((prev) =>
          prev.map((m) => (m.id === id ? { ...m, notes: trimmed } : m)),
        );
      });
    },
    [directoryTarget, enqueueDirWrite],
  );

  const saveMockInterviewTranscript = useCallback(
    async (id: string, transcript: string): Promise<void> => {
      if (!directoryTarget) {
        await updateMockInterviewTranscript(id, transcript);
        return;
      }
      await enqueueDirWrite(async () => {
        const trimmed = transcript.trim() || undefined;
        const nextIndex = await updateDirectoryMockInterview(
          directoryTarget,
          dirIndexRef.current,
          id,
          { transcript: trimmed },
        );
        dirIndexRef.current = nextIndex;
        setDirMockInterviews((prev) =>
          prev.map((m) => (m.id === id ? { ...m, transcript: trimmed } : m)),
        );
      });
    },
    [directoryTarget, enqueueDirWrite],
  );

  const toggleMockStar = useCallback(
    async (id: string): Promise<void> => {
      if (!directoryTarget) {
        await toggleMockInterviewStar(id);
        return;
      }
      await enqueueDirWrite(async () => {
        const currentMeta = (dirIndexRef.current.mockInterviews ?? []).find((m) => m.id === id);
        const nextStarred = !(currentMeta?.starred ?? false);
        const nextIndex = await updateDirectoryMockInterview(
          directoryTarget,
          dirIndexRef.current,
          id,
          { starred: nextStarred },
        );
        dirIndexRef.current = nextIndex;
        setDirMockInterviews((prev) =>
          prev.map((m) => (m.id === id ? { ...m, starred: nextStarred } : m)),
        );
      });
    },
    [directoryTarget, enqueueDirWrite],
  );

  const removeMockInterviews = useCallback(
    async (ids: string[]): Promise<void> => {
      if (!directoryTarget) {
        await deleteMockInterviews(ids);
        return;
      }
      await enqueueDirWrite(async () => {
        const nextIndex = await deleteDirectoryMockInterviews(
          directoryTarget,
          dirIndexRef.current,
          ids,
        );
        dirIndexRef.current = nextIndex;
        const idSet = new Set(ids);
        setDirMockInterviews((prev) => prev.filter((m) => !idSet.has(m.id)));
      });
    },
    [directoryTarget, enqueueDirWrite],
  );

  return {
    questions,
    responses,
    mockInterviews,
    libraryError,
    isUsingCustomDirectory: directoryTarget !== null,
    addQuestion,
    renameQuestion,
    replaceQuestionMedia,
    removeQuestion,
    addResponse,
    renameResponse,
    saveResponseNotes,
    saveResponseTranscript,
    importQuestionBundle,
    toggleStar,
    removeResponses,
    addMockInterview,
    renameMockInterview,
    saveMockInterviewNotes,
    saveMockInterviewTranscript,
    toggleMockStar,
    removeMockInterviews,
  };
}
