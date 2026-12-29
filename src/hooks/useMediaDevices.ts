import { useCallback, useEffect, useState } from 'react';
import type { MediaDeviceOption } from '../types';

interface UseMediaDevicesResult {
  audioDevices: MediaDeviceOption[];
  videoDevices: MediaDeviceOption[];
  isLoading: boolean;
  error: string | null;
  refreshDevices: (requestPermission?: boolean) => Promise<void>;
}

export function useMediaDevices(): UseMediaDevicesResult {
  const [audioDevices, setAudioDevices] = useState<MediaDeviceOption[]>([]);
  const [videoDevices, setVideoDevices] = useState<MediaDeviceOption[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshDevices = useCallback(async (requestPermission = false) => {
    if (!navigator.mediaDevices?.enumerateDevices) {
      setError('Media devices API is not supported in this environment.');
      return;
    }

    setIsLoading(true);
    setError(null);

    let tempStream: MediaStream | null = null;
    try {
      if (requestPermission && navigator.mediaDevices.getUserMedia) {
        try {
          tempStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
        } catch {
          // Fallback to audio-only permission if camera is unavailable
          try {
            tempStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          } catch {
            // Permission denied or no devices; enumerateDevices still returns what is available
          }
        }
      }

      const devices = await navigator.mediaDevices.enumerateDevices();

      const audios: MediaDeviceOption[] = devices
        .filter((d) => d.kind === 'audioinput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          kind: 'audioinput',
          label: d.label || `Microphone ${idx + 1}`,
        }));

      const videos: MediaDeviceOption[] = devices
        .filter((d) => d.kind === 'videoinput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          kind: 'videoinput',
          label: d.label || `Camera ${idx + 1}`,
        }));

      setAudioDevices(audios);
      setVideoDevices(videos);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to list media devices.');
    } finally {
      if (tempStream) {
        tempStream.getTracks().forEach((t) => t.stop());
      }
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshDevices(false);

    const handleDeviceChange = () => {
      void refreshDevices(false);
    };

    navigator.mediaDevices?.addEventListener?.('devicechange', handleDeviceChange);
    return () => {
      navigator.mediaDevices?.removeEventListener?.('devicechange', handleDeviceChange);
    };
  }, [refreshDevices]);

  return { audioDevices, videoDevices, isLoading, error, refreshDevices };
}
