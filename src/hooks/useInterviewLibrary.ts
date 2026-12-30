import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createQuestion,
  createResponse,
  db,
  deleteQuestion,
  deleteResponses,
  toggleResponseStar,
  updateQuestionTitle,
} from '../db/database';
import {
  createDirectoryQuestion,
  createDirectoryResponse,
  deleteDirectoryQuestion,
  deleteDirectoryResponses,
  loadDirectoryLibrary,
  renameDirectoryQuestion,
  toggleDirectoryResponseStar,
  type DirectoryTarget,
} from '../lib/directoryStorage';
import { useAppStore } from '../store/useAppStore';
import type { InterviewResponse, Question } from '../types';
import type { LibraryIndex } from '../types/electron';

export function useInterviewLibrary(activeQuestionId: string | null) {
  const storageDirectoryPath = useAppStore((s) => s.storageDirectoryPath);
  const webDirectoryHandle = useAppStore((s) => s.webDirectoryHandle);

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
    removeQuestion,
    addResponse,
    toggleStar,
    removeResponses,
  };
}
