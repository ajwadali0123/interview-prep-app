import { beforeEach, describe, expect, it } from 'vitest';
import { useAppStore } from '../store/useAppStore';
import type { InterviewResponse } from '../types';

const makeResponse = (id: string, starred: boolean): InterviewResponse => ({
  id,
  questionId: 'q-1',
  hasVideo: true,
  mediaBlob: new Blob(['test'], { type: 'video/webm' }),
  mimeType: 'video/webm',
  durationMs: 5000,
  starred,
  createdAt: Date.now(),
});

describe('useAppStore', () => {
  beforeEach(() => {
    useAppStore.setState({
      audioInputId: 'default',
      videoInputId: 'default',
      activeQuestionId: null,
      selectedResponseId: null,
      checkedResponseIds: [],
      isSettingsOpen: false,
    });
  });

  it('persists selected audio and video input devices and noise suppression', () => {
    useAppStore.getState().setAudioInputId('mic-123');
    useAppStore.getState().setVideoInputId('cam-456');
    useAppStore.getState().setNoiseSuppressionEnabled(true);

    expect(useAppStore.getState().audioInputId).toBe('mic-123');
    expect(useAppStore.getState().videoInputId).toBe('cam-456');
    expect(useAppStore.getState().noiseSuppressionEnabled).toBe(true);
  });

  it('selects only unstarred responses with selectAllUnstarred', () => {
    const responses = [
      makeResponse('r1', true),
      makeResponse('r2', false),
      makeResponse('r3', false),
      makeResponse('r4', true),
    ];

    useAppStore.getState().selectAllUnstarred(responses);
    expect(useAppStore.getState().checkedResponseIds).toEqual(['r2', 'r3']);

    useAppStore.getState().clearCheckedResponses();
    expect(useAppStore.getState().checkedResponseIds).toEqual([]);
  });
});
