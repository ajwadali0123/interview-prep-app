import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { InterviewResponse } from '../types';

interface AppState {
  // Media device preferences ('default' uses system default device)
  audioInputId: string;
  videoInputId: string;
  noiseSuppressionEnabled: boolean;
  recordSystemAudio: boolean;
  storageDirectoryPath: string | null;
  webDirectoryHandle: FileSystemDirectoryHandle | null;
  defaultRecordingsSeeded: boolean;
  seededDefaultIds: string[];

  // Navigation & active selection
  activeView: 'questions' | 'mock-interview';
  activeQuestionId: string | null;
  selectedResponseId: string | null;
  checkedResponseIds: string[];
  mockInterviewOrderIds: string[];
  selectedMockInterviewId: string | null;
  checkedMockInterviewIds: string[];

  // Modal states
  isSettingsOpen: boolean;

  setAudioInputId: (id: string) => void;
  setVideoInputId: (id: string) => void;
  setNoiseSuppressionEnabled: (enabled: boolean) => void;
  setRecordSystemAudio: (enabled: boolean) => void;
  setStorageDirectoryPath: (path: string | null) => void;
  setWebDirectoryHandle: (handle: FileSystemDirectoryHandle | null) => void;
  setDefaultRecordingsSeeded: (seeded: boolean) => void;
  addSeededDefaultIds: (ids: string[]) => void;
  setActiveView: (view: 'questions' | 'mock-interview') => void;
  setActiveQuestionId: (id: string | null) => void;
  setSelectedResponseId: (id: string | null) => void;
  setMockInterviewOrderIds: (ids: string[]) => void;
  setSelectedMockInterviewId: (id: string | null) => void;
  setSettingsOpen: (open: boolean) => void;

  toggleResponseChecked: (id: string) => void;
  setCheckedResponseIds: (ids: string[]) => void;
  selectAllUnstarred: (responses: Pick<InterviewResponse, 'id' | 'starred'>[]) => void;
  clearCheckedResponses: () => void;

  toggleMockInterviewChecked: (id: string) => void;
  setCheckedMockInterviewIds: (ids: string[]) => void;
  selectAllUnstarredMockInterviews: (items: Pick<InterviewResponse, 'id' | 'starred'>[]) => void;
  clearCheckedMockInterviews: () => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      audioInputId: 'default',
      videoInputId: 'default',
      noiseSuppressionEnabled: false,
      recordSystemAudio: false,
      storageDirectoryPath: null,
      webDirectoryHandle: null,
      defaultRecordingsSeeded: false,
      seededDefaultIds: [],
      activeView: 'questions',
      activeQuestionId: null,
      selectedResponseId: null,
      checkedResponseIds: [],
      mockInterviewOrderIds: [],
      selectedMockInterviewId: null,
      checkedMockInterviewIds: [],
      isSettingsOpen: false,

      setAudioInputId: (audioInputId) => set({ audioInputId }),
      setVideoInputId: (videoInputId) => set({ videoInputId }),
      setNoiseSuppressionEnabled: (noiseSuppressionEnabled) => set({ noiseSuppressionEnabled }),
      setRecordSystemAudio: (recordSystemAudio) => set({ recordSystemAudio }),
      setStorageDirectoryPath: (storageDirectoryPath) => set({ storageDirectoryPath }),
      setWebDirectoryHandle: (webDirectoryHandle) => set({ webDirectoryHandle }),
      setDefaultRecordingsSeeded: (defaultRecordingsSeeded) => set({ defaultRecordingsSeeded }),
      addSeededDefaultIds: (ids) =>
        set((state) => ({
          seededDefaultIds: Array.from(new Set([...state.seededDefaultIds, ...ids])),
        })),
      setActiveView: (activeView) => set({ activeView }),
      setActiveQuestionId: (activeQuestionId) =>
        set({
          activeView: 'questions',
          activeQuestionId,
          selectedResponseId: null,
          checkedResponseIds: [],
        }),
      setSelectedResponseId: (selectedResponseId) => set({ selectedResponseId }),
      setMockInterviewOrderIds: (mockInterviewOrderIds) => set({ mockInterviewOrderIds }),
      setSelectedMockInterviewId: (selectedMockInterviewId) => set({ selectedMockInterviewId }),
      setSettingsOpen: (isSettingsOpen) => set({ isSettingsOpen }),

      toggleResponseChecked: (id) =>
        set((state) => ({
          checkedResponseIds: state.checkedResponseIds.includes(id)
            ? state.checkedResponseIds.filter((item) => item !== id)
            : [...state.checkedResponseIds, id],
        })),

      setCheckedResponseIds: (checkedResponseIds) => set({ checkedResponseIds }),

      selectAllUnstarred: (responses) =>
        set({
          checkedResponseIds: responses.filter((r) => !r.starred).map((r) => r.id),
        }),

      clearCheckedResponses: () => set({ checkedResponseIds: [] }),

      toggleMockInterviewChecked: (id) =>
        set((state) => ({
          checkedMockInterviewIds: state.checkedMockInterviewIds.includes(id)
            ? state.checkedMockInterviewIds.filter((item) => item !== id)
            : [...state.checkedMockInterviewIds, id],
        })),

      setCheckedMockInterviewIds: (checkedMockInterviewIds) => set({ checkedMockInterviewIds }),

      selectAllUnstarredMockInterviews: (items) =>
        set({
          checkedMockInterviewIds: items.filter((r) => !r.starred).map((r) => r.id),
        }),

      clearCheckedMockInterviews: () => set({ checkedMockInterviewIds: [] }),
    }),
    {
      name: 'interview-prep-settings',
      partialize: (state) => ({
        audioInputId: state.audioInputId,
        videoInputId: state.videoInputId,
        noiseSuppressionEnabled: state.noiseSuppressionEnabled,
        recordSystemAudio: state.recordSystemAudio,
        storageDirectoryPath: state.storageDirectoryPath,
        defaultRecordingsSeeded: state.defaultRecordingsSeeded,
        seededDefaultIds: state.seededDefaultIds,
        mockInterviewOrderIds: state.mockInterviewOrderIds,
        activeQuestionId: state.activeQuestionId,
      }),
    },
  ),
);
