import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createQuestion,
  createResponse,
  db,
  deleteQuestion,
  deleteResponses,
  toggleResponseStar,
  updateQuestionMedia,
  updateQuestionTitle,
  updateResponseLabel,
} from '../db/database';
import {
  createDirectoryQuestion,
  createDirectoryResponse,
  deleteDirectoryQuestion,
  deleteDirectoryResponses,
  loadDirectoryLibrary,
  renameDirectoryQuestion,
  renameDirectoryResponse,
  toggleDirectoryResponseStar,
  updateDirectoryQuestionMedia,
  type DirectoryTarget,
} from '../lib/directoryStorage';
import { seedNewDefaultRecordingsToDb } from '../lib/defaultRecordings';
import { useAppStore } from '../store/useAppStore';
import type { InterviewResponse, Question } from '../types';
import type { LibraryIndex } from '../types/electron';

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
  const [dirIndex, setDirIndex] = useState<LibraryIndex>({ questions: [], responses: [] });
  const [libraryError, setLibraryError] = useState<string | null>(null);

  const reloadDirectory = useCallback(async () => {
    if (!directoryTarget) return;
    setLibraryError(null);
    try {
      const loaded = await loadDirectoryLibrary(directoryTarget);
      setDirQuestions(loaded.questions);
      setDirResponses(loaded.responses);
      setDirIndex(loaded.index);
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
      setDirQuestions([]);
      setDirResponses([]);
      setDirIndex({ questions: [], responses: [] });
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
      () => (directoryTarget ? Promise.resolve([] as Question[]) : db.questions.orderBy('createdAt').toArray()),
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

  const addQuestion = useCallback(
    async (input: Omit<Question, 'id' | 'createdAt'>): Promise<Question> => {
      if (!directoryTarget) {
        return createQuestion(input);
      }
      const { question, nextIndex } = await createDirectoryQuestion(directoryTarget, dirIndex, input);
      setDirIndex(nextIndex);
      setDirQuestions((prev) => [...prev, question]);
      return question;
    },
    [directoryTarget, dirIndex],
  );

  const renameQuestion = useCallback(
    async (id: string, title: string): Promise<void> => {
      if (!directoryTarget) {
        await updateQuestionTitle(id, title);
        return;
      }
      const nextIndex = await renameDirectoryQuestion(directoryTarget, dirIndex, id, title);
      setDirIndex(nextIndex);
      const trimmed = title.trim();
      if (trimmed) {
        setDirQuestions((prev) => prev.map((q) => (q.id === id ? { ...q, title: trimmed } : q)));
      }
    },
    [directoryTarget, dirIndex],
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
      const nextIndex = await updateDirectoryQuestionMedia(directoryTarget, dirIndex, id, media);
      setDirIndex(nextIndex);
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
    },
    [directoryTarget, dirIndex],
  );

  const removeQuestion = useCallback(
    async (id: string): Promise<void> => {
      if (!directoryTarget) {
        await deleteQuestion(id);
        return;
      }
      const nextIndex = await deleteDirectoryQuestion(directoryTarget, dirIndex, id);
      setDirIndex(nextIndex);
      setDirQuestions((prev) => prev.filter((q) => q.id !== id));
      setDirResponses((prev) => prev.filter((r) => r.questionId !== id));
    },
    [directoryTarget, dirIndex],
  );

  const addResponse = useCallback(
    async (
      input: Omit<InterviewResponse, 'id' | 'createdAt' | 'starred'>,
    ): Promise<InterviewResponse> => {
      if (!directoryTarget) {
        return createResponse(input);
      }
      const { response, nextIndex } = await createDirectoryResponse(directoryTarget, dirIndex, input);
      setDirIndex(nextIndex);
      setDirResponses((prev) => [response, ...prev]);
      return response;
    },
    [directoryTarget, dirIndex],
  );

  const toggleStar = useCallback(
    async (id: string): Promise<void> => {
      if (!directoryTarget) {
        await toggleResponseStar(id);
        return;
      }
      const nextIndex = await toggleDirectoryResponseStar(directoryTarget, dirIndex, id);
      setDirIndex(nextIndex);
      setDirResponses((prev) =>
        prev.map((r) => (r.id === id ? { ...r, starred: !r.starred } : r)),
      );
    },
    [directoryTarget, dirIndex],
  );

  const renameResponse = useCallback(
    async (id: string, label: string): Promise<void> => {
      if (!directoryTarget) {
        await updateResponseLabel(id, label);
        return;
      }
      const nextIndex = await renameDirectoryResponse(directoryTarget, dirIndex, id, label);
      setDirIndex(nextIndex);
      const trimmed = label.trim() || undefined;
      setDirResponses((prev) => prev.map((r) => (r.id === id ? { ...r, label: trimmed } : r)));
    },
    [directoryTarget, dirIndex],
  );

  const removeResponses = useCallback(
    async (ids: string[]): Promise<void> => {
      if (!directoryTarget) {
        await deleteResponses(ids);
        return;
      }
      const nextIndex = await deleteDirectoryResponses(directoryTarget, dirIndex, ids);
      setDirIndex(nextIndex);
      const idSet = new Set(ids);
      setDirResponses((prev) => prev.filter((r) => !idSet.has(r.id)));
    },
    [directoryTarget, dirIndex],
  );

  return {
    questions,
    responses,
    libraryError,
    isUsingCustomDirectory: directoryTarget !== null,
    addQuestion,
    renameQuestion,
    replaceQuestionMedia,
    removeQuestion,
    addResponse,
    renameResponse,
    toggleStar,
    removeResponses,
  };
}
