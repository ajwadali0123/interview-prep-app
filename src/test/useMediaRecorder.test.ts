import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useMediaRecorder } from '../hooks/useMediaRecorder';

class MockMediaRecorder {
  state: 'inactive' | 'recording' = 'inactive';
  mimeType: string;
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;

  constructor(_stream: MediaStream, options?: { mimeType?: string }) {
    this.mimeType = options?.mimeType ?? 'video/webm';
  }

  static isTypeSupported = vi.fn(() => true);

  start() {
    this.state = 'recording';
  }

  stop() {
    this.state = 'inactive';
    this.ondataavailable?.({ data: new Blob(['chunk'], { type: this.mimeType }) });
    this.onstop?.();
  }
}

describe('useMediaRecorder', () => {
  const stopTrack = vi.fn();

  beforeEach(() => {
    stopTrack.mockReset();
    vi.stubGlobal('MediaRecorder', MockMediaRecorder);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('starts preview, records, stops, and returns a recorded Blob', async () => {
    const mockStream = {
      getTracks: () => [{ stop: stopTrack }],
      getVideoTracks: () => [{ kind: 'video', stop: stopTrack }],
      getAudioTracks: () => [{ kind: 'audio', stop: stopTrack }],
    } as unknown as MediaStream;

    const getUserMedia = vi.fn().mockResolvedValue(mockStream);
    vi.stubGlobal('navigator', {
      mediaDevices: {
        getUserMedia,
      },
    });

    const { result } = renderHook(() =>
      useMediaRecorder({
        audioDeviceId: 'default',
        videoDeviceId: 'default',
        enableVideo: true,
      }),
    );

    await act(async () => {
      await result.current.startPreview();
    });

    expect(getUserMedia).toHaveBeenCalledWith(
      expect.objectContaining({
        audio: expect.objectContaining({ channelCount: { ideal: 1 } }),
      }),
    );

    expect(result.current.status).toBe('previewing');
    expect(result.current.actualHasVideo).toBe(true);

    act(() => {
      result.current.startRecording();
    });
    expect(result.current.status).toBe('recording');

    act(() => {
      result.current.stopRecording();
    });
    expect(result.current.status).toBe('stopped');
    expect(result.current.recordedResult).not.toBeNull();
    expect(result.current.recordedResult?.hasVideo).toBe(true);
    expect(result.current.recordedResult?.blob.size).toBeGreaterThan(0);

    act(() => {
      result.current.reset();
    });
    expect(result.current.status).toBe('idle');
    expect(result.current.recordedResult).toBeNull();
    expect(stopTrack).toHaveBeenCalled();
  });

  it('falls back to audio-only when camera access fails', async () => {
    const audioOnlyStream = {
      getTracks: () => [{ stop: stopTrack }],
      getVideoTracks: () => [],
      getAudioTracks: () => [{ kind: 'audio', stop: stopTrack }],
    } as unknown as MediaStream;

    const getUserMedia = vi
      .fn()
      .mockRejectedValueOnce(new Error('Camera not found'))
      .mockResolvedValueOnce(audioOnlyStream);

    vi.stubGlobal('navigator', {
      mediaDevices: { getUserMedia },
    });

    const { result } = renderHook(() =>
      useMediaRecorder({
        audioDeviceId: 'default',
        videoDeviceId: 'default',
        enableVideo: true,
      }),
    );

    await act(async () => {
      await result.current.startPreview();
    });

    expect(result.current.status).toBe('previewing');
    expect(result.current.actualHasVideo).toBe(false);
    expect(result.current.warning).toContain('Camera unavailable');
    expect(result.current.error).toBeNull();
  });
});
