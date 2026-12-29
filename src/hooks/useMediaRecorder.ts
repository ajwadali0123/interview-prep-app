import { useCallback, useEffect, useRef, useState } from 'react';
import { applyNoiseSuppression } from '../lib/noiseSuppression';
import { getSupportedMimeType } from '../lib/utils';

export type RecorderStatus = 'idle' | 'initializing' | 'previewing' | 'recording' | 'stopped';

interface UseMediaRecorderOptions {
  audioDeviceId: string;
  videoDeviceId: string;
  enableVideo: boolean;
  noiseSuppression?: boolean;
}

interface RecordedResult {
  blob: Blob;
  mimeType: string;
  durationMs: number;
  hasVideo: boolean;
}

export function useMediaRecorder({
  audioDeviceId,
  videoDeviceId,
  enableVideo,
  noiseSuppression = false,
}: UseMediaRecorderOptions) {
  const [status, setStatus] = useState<RecorderStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [durationMs, setDurationMs] = useState(0);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [recordedResult, setRecordedResult] = useState<RecordedResult | null>(null);
  const [actualHasVideo, setActualHasVideo] = useState(enableVideo);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const rawStreamRef = useRef<MediaStream | null>(null);
  const noiseCleanupRef = useRef<(() => void) | null>(null);
  const previewAttemptRef = useRef<number>(0);
  const timerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);

  const stopTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const stopStream = useCallback(() => {
    if (noiseCleanupRef.current) {
      noiseCleanupRef.current();
      noiseCleanupRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (rawStreamRef.current) {
      rawStreamRef.current.getTracks().forEach((track) => track.stop());
      rawStreamRef.current = null;
    }
    setStream(null);
  }, []);

  const startPreview = useCallback(async () => {
    const attemptId = ++previewAttemptRef.current;
    stopTimer();
    stopStream();
    setError(null);
    setWarning(null);
    setRecordedResult(null);
    setDurationMs(0);
    setStatus('initializing');

    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Media capture is not supported in this environment.');
      setStatus('idle');
      return;
    }

    const hasCustomAudioDevice = Boolean(audioDeviceId && audioDeviceId !== 'default');
    const audioConstraint: boolean | MediaTrackConstraints =
      hasCustomAudioDevice || noiseSuppression
        ? {
            ...(noiseSuppression ? { noiseSuppression: true } : {}),
            ...(hasCustomAudioDevice ? { deviceId: { exact: audioDeviceId } } : {}),
          }
        : true;

    const videoConstraint: boolean | MediaTrackConstraints = enableVideo
      ? videoDeviceId && videoDeviceId !== 'default'
        ? { deviceId: { exact: videoDeviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
        : { width: { ideal: 1280 }, height: { ideal: 720 } }
      : false;

    try {
      let rawStream: MediaStream;
      let hasVideoTrack = enableVideo;

      try {
        rawStream = await navigator.mediaDevices.getUserMedia({
          audio: audioConstraint,
          video: videoConstraint,
        });
        if (enableVideo && rawStream.getVideoTracks().length === 0) {
          hasVideoTrack = false;
          if (attemptId === previewAttemptRef.current) {
            setWarning('Camera unavailable — continuing with microphone only.');
          }
        }
      } catch (err) {
        // If video was requested but camera failed/not present, fall back to audio-only if audio works
        if (enableVideo) {
          try {
            rawStream = await navigator.mediaDevices.getUserMedia({
              audio: audioConstraint,
              video: false,
            });
          } catch {
            // If a specific audio device failed, fall back to default microphone
            rawStream = await navigator.mediaDevices.getUserMedia({
              audio: true,
              video: false,
            });
          }
          hasVideoTrack = false;
          if (attemptId === previewAttemptRef.current) {
            setWarning('Camera unavailable — continuing with microphone only.');
          }
        } else {
          throw err;
        }
      }

      if (attemptId !== previewAttemptRef.current) {
        rawStream.getTracks().forEach((t) => t.stop());
        return;
      }

      rawStreamRef.current = rawStream;

      let finalStream = rawStream;
      if (noiseSuppression) {
        const suppressed = await applyNoiseSuppression(rawStream);
        if (attemptId !== previewAttemptRef.current) {
          suppressed.cleanup();
          suppressed.stream.getTracks().forEach((t) => t.stop());
          rawStream.getTracks().forEach((t) => t.stop());
          return;
        }
        finalStream = suppressed.stream;
        noiseCleanupRef.current = suppressed.cleanup;
      }

      streamRef.current = finalStream;
      setStream(finalStream);
      setActualHasVideo(hasVideoTrack && finalStream.getVideoTracks().length > 0);
      setStatus('previewing');
    } catch (err) {
      if (attemptId !== previewAttemptRef.current) return;
      setError(
        err instanceof Error
          ? err.message
          : 'Could not access microphone or camera. Please check permissions and Settings.',
      );
      setStatus('idle');
    }
  }, [audioDeviceId, videoDeviceId, enableVideo, noiseSuppression, stopStream, stopTimer]);

  const startRecording = useCallback(() => {
    if (!streamRef.current) return;
    setError(null);
    chunksRef.current = [];
    setRecordedResult(null);

    const hasVideo = streamRef.current.getVideoTracks().length > 0;
    const mimeType = getSupportedMimeType(hasVideo);

    try {
      const recorder = new MediaRecorder(streamRef.current, { mimeType });
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        stopTimer();
        const elapsed = Date.now() - startTimeRef.current;
        const finalMime = recorder.mimeType || mimeType;
        const blob = new Blob(chunksRef.current, { type: finalMime });
        setDurationMs(elapsed);
        setRecordedResult({
          blob,
          mimeType: finalMime,
          durationMs: elapsed,
          hasVideo,
        });
        setStatus('stopped');
      };

      startTimeRef.current = Date.now();
      setDurationMs(0);
      recorder.start(250);
      setStatus('recording');

      timerRef.current = window.setInterval(() => {
        setDurationMs(Date.now() - startTimeRef.current);
      }, 100);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start MediaRecorder.');
    }
  }, [stopTimer]);

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  }, []);

  const reset = useCallback(() => {
    previewAttemptRef.current += 1;
    stopTimer();
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    mediaRecorderRef.current = null;
    stopStream();
    chunksRef.current = [];
    setRecordedResult(null);
    setDurationMs(0);
    setError(null);
    setWarning(null);
    setStatus('idle');
  }, [stopStream, stopTimer]);

  useEffect(() => {
    return () => {
      previewAttemptRef.current += 1;
      stopTimer();
      stopStream();
    };
  }, [stopStream, stopTimer]);

  return {
    status,
    error,
    warning,
    durationMs,
    stream,
    actualHasVideo,
    recordedResult,
    startPreview,
    startRecording,
    stopRecording,
    reset,
  };
}
