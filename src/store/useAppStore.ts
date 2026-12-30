import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { InterviewResponse } from '../types';

interface AppState {
  // Media device preferences ('default' uses system default device)
  audioInputId: string;
  videoInputId: string;
  noiseSuppressionEnabled: boolean;
  storageDirectoryPath: string | null;
  webDirectoryHandle: FileSystemDirectoryHandle | null;
  defaultRecordingsSeeded: boolean;
  seededDefaultIds: string[];

  // Navigation & active selection
  activeQuestionId: string | null;
  selectedResponseId: string | null;
  checkedResponseIds: string[];

  // Modal states
  isSettingsOpen: boolean;

  setAudioInputId: (id: string) => void;
  setVideoInputId: (id: string) => void;
  setNoiseSuppressionEnabled: (enabled: boolean) => void;
  setStorageDirectoryPath: (path: string | null) => void;
  setWebDirectoryHandle: (handle: FileSystemDirectoryHandle | null) => void;
  setDefaultRecordingsSeeded: (seeded: boolean) => void;
  addSeededDefaultIds: (ids: string[]) => void;
  setActiveQuestionId: (id: string | null) => void;
  setSelectedResponseId: (id: string | null) => void;
  setSettingsOpen: (open: boolean) => void;

  toggleResponseChecked: (id: string) => void;
  setCheckedResponseIds: (ids: string[]) => void;
  selectAllUnstarred: (responses: InterviewResponse[]) => void;
  clearCheckedResponses: () => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      audioInputId: 'default',
      videoInputId: 'default',
      noiseSuppressionEnabled: false,
      storageDirectoryPath: null,
      webDirectoryHandle: null,
      defaultRecordingsSeeded: false,
      seededDefaultIds: [],
      activeQuestionId: null,
      selectedResponseId: null,
      checkedResponseIds: [],
      isSettingsOpen: false,

      setAudioInputId: (audioInputId) => set({ audioInputId }),
      setVideoInputId: (videoInputId) => set({ videoInputId }),
      setNoiseSuppressionEnabled: (noiseSuppressionEnabled) => set({ noiseSuppressionEnabled }),
      setStorageDirectoryPath: (storageDirectoryPath) => set({ storageDirectoryPath }),
      setWebDirectoryHandle: (webDirectoryHandle) => set({ webDirectoryHandle }),
      setDefaultRecordingsSeeded: (defaultRecordingsSeeded) => set({ defaultRecordingsSeeded }),
      addSeededDefaultIds: (ids) =>
        set((state) => ({
          seededDefaultIds: Array.from(new Set([...state.seededDefaultIds, ...ids])),
        })),
      setActiveQuestionId: (activeQuestionId) =>
        set({
          activeQuestionId,
          selectedResponseId: null,
          checkedResponseIds: [],
        }),
      setSelectedResponseId: (selectedResponseId) => set({ selectedResponseId }),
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
    }),
    {
      name: 'interview-prep-settings',
      partialize: (state) => ({
        audioInputId: state.audioInputId,
        videoInputId: state.videoInputId,
        noiseSuppressionEnabled: state.noiseSuppressionEnabled,
        storageDirectoryPath: state.storageDirectoryPath,
        defaultRecordingsSeeded: state.defaultRecordingsSeeded,
        seededDefaultIds: state.seededDefaultIds,
        activeQuestionId: state.activeQuestionId,
      }),
    },
  ),
);
