import {
  AlertTriangle,
  Circle,
  Mic,
  Play,
  RotateCcw,
  Save,
  SkipForward,
  Square,
  Video,
  Volume2,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useMediaRecorder } from '../hooks/useMediaRecorder';
import { formatDuration } from '../lib/utils';
import { useAppStore } from '../store/useAppStore';
import type { Question } from '../types';
import { MediaPlayer } from './MediaPlayer';
import { Button } from './ui/Button';
import { Dialog, DialogContent } from './ui/Dialog';
import { Switch } from './ui/Switch';

export interface MockInterviewSavePayload {
  label?: string;
  questionIds: string[];
  questionTitles: string[];
  blob: Blob;
  mimeType: string;
  durationMs: number;
  hasVideo: boolean;
}

interface MockInterviewModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orderedQuestions: Question[];
  onSave: (payload: MockInterviewSavePayload) => Promise<void>;
}

export function MockInterviewModal({
  open,
  onOpenChange,
  orderedQuestions,
  onSave,
}: MockInterviewModalProps) {
  const audioInputId = useAppStore((s) => s.audioInputId);
  const videoInputId = useAppStore((s) => s.videoInputId);
  const noiseSuppressionEnabled = useAppStore((s) => s.noiseSuppressionEnabled);
  const recordSystemAudio = useAppStore((s) => s.recordSystemAudio);

  const [label, setLabel] = useState('');
  const [enableVideo, setEnableVideo] = useState(true);
  const [readyForPreview, setReadyForPreview] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPromptPlaying, setIsPromptPlaying] = useState(false);

  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const promptAudioRef = useRef<HTMLAudioElement | null>(null);
  const promptUrlRef = useRef<string | null>(null);

  const {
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
  } = useMediaRecorder({
    audioDeviceId: audioInputId,
    videoDeviceId: videoInputId,
    enableVideo,
    noiseSuppression: noiseSuppressionEnabled,
    recordSystemAudio,
  });

  const stopPromptPlayback = useCallback(() => {
    if (promptAudioRef.current) {
      promptAudioRef.current.pause();
      promptAudioRef.current.currentTime = 0;
    }
    if (promptUrlRef.current) {
      URL.revokeObjectURL(promptUrlRef.current);
      promptUrlRef.current = null;
    }
    setIsPromptPlaying(false);
  }, []);

  const playQuestionAt = useCallback(
    (index: number) => {
      const target = orderedQuestions[index];
      if (!target) return;

      setCurrentIndex(index);
      stopPromptPlayback();

      let url = target.mediaUrl ?? null;
      if (!url && target.mediaBlob) {
        url = URL.createObjectURL(target.mediaBlob);
        promptUrlRef.current = url;
      }
      if (!url) return;

      if (!promptAudioRef.current) {
        promptAudioRef.current = new Audio();
      }
      const audio = promptAudioRef.current;
      audio.src = url;
      audio.currentTime = 0;
      audio.onended = () => setIsPromptPlaying(false);
      setIsPromptPlaying(true);
      void audio.play().catch(() => {
        setIsPromptPlaying(false);
      });
    },
    [orderedQuestions, stopPromptPlayback],
  );

  useEffect(() => {
    if (open) {
      setLabel('');
      setEnableVideo(true);
      setCurrentIndex(0);
      setShowDiscardConfirm(false);
      setReadyForPreview(true);
    } else {
      setReadyForPreview(false);
      setShowDiscardConfirm(false);
      stopPromptPlayback();
      reset();
    }
  }, [open, reset, stopPromptPlayback]);

  useEffect(() => {
    if (open && readyForPreview) {
      void startPreview();
    }
  }, [open, readyForPreview, enableVideo, startPreview]);

  useEffect(() => {
    if (videoPreviewRef.current) {
      videoPreviewRef.current.srcObject = stream;
    }
  }, [stream]);

  const hasUnsavedRecording =
    status === 'recording' || (status === 'stopped' && recordedResult !== null);

  const handleRequestClose = (nextOpen: boolean) => {
    if (nextOpen) {
      onOpenChange(true);
      return;
    }
    if (hasUnsavedRecording && !isSaving) {
      setShowDiscardConfirm(true);
      return;
    }
    onOpenChange(false);
  };

  const handleSave = async () => {
    if (!recordedResult) return;
    setIsSaving(true);
    try {
      await onSave({
        label: label.trim() || undefined,
        questionIds: orderedQuestions.map((q) => q.id),
        questionTitles: orderedQuestions.map((q) => q.title),
        blob: recordedResult.blob,
        mimeType: recordedResult.mimeType,
        durationMs: recordedResult.durationMs,
        hasVideo: recordedResult.hasVideo,
      });
      onOpenChange(false);
    } finally {
      setIsSaving(false);
    }
  };

  const currentQuestion = orderedQuestions[currentIndex] ?? null;
  const hasNextQuestion = currentIndex < orderedQuestions.length - 1;

  return (
    <>
      <Dialog open={open} onOpenChange={handleRequestClose}>
        <DialogContent
          title="Record Mock Interview"
          description="Play through your ordered questions while recording your full interview."
          className="max-w-3xl"
        >
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="mock-interview-label" className="text-xs font-medium text-zinc-300">
                Interview Label (Optional)
              </label>
              <input
                id="mock-interview-label"
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g., Full Behavioral Loop #1"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
              />
            </div>

            <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950/60 px-3.5 py-2.5">
              <div className="flex items-center gap-2.5">
                <Video className="h-4 w-4 text-indigo-400" />
                <div>
                  <p className="text-sm font-medium text-zinc-200">Include Camera Video</p>
                  <p className="text-xs text-zinc-500">
                    Uses your default or selected camera from Settings
                  </p>
                </div>
              </div>
              <Switch
                checked={enableVideo}
                onCheckedChange={setEnableVideo}
                disabled={status === 'recording' || status === 'stopped'}
              />
            </div>

            {/* Question Prompt Controls */}
            {orderedQuestions.length > 0 && status !== 'stopped' && (
              <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Volume2 className="h-4 w-4 shrink-0 text-indigo-400" />
                    <div className="min-w-0">
                      <p className="text-xs text-zinc-400">
                        Question {currentIndex + 1} of {orderedQuestions.length}
                      </p>
                      <p className="truncate text-sm font-medium text-zinc-100">
                        {currentQuestion?.title}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => playQuestionAt(currentIndex)}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>{isPromptPlaying ? 'Replay Question' : 'Play / Replay'}</span>
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={!hasNextQuestion}
                      onClick={() => playQuestionAt(currentIndex + 1)}
                    >
                      <SkipForward className="h-3.5 w-3.5" />
                      <span>Next Question</span>
                    </Button>
                  </div>
                </div>

                {/* Play specific question */}
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {orderedQuestions.map((q, idx) => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => playQuestionAt(idx)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                        idx === currentIndex
                          ? 'border-indigo-500/60 bg-indigo-600/20 text-indigo-200'
                          : 'border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                      }`}
                    >
                      <Play className="h-3 w-3 shrink-0" />
                      <span className="max-w-[160px] truncate">
                        {idx + 1}. {q.title}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {warning && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200"
              >
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                <span>{warning}</span>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
              >
                {error}
              </div>
            )}

            {status === 'stopped' && recordedResult ? (
              <div className="space-y-2">
                <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
                  Preview Mock Interview ({formatDuration(recordedResult.durationMs)})
                </p>
                <MediaPlayer
                  blob={recordedResult.blob}
                  hasVideo={recordedResult.hasVideo}
                  durationMs={recordedResult.durationMs}
                  title={label || 'Mock Interview'}
                  compact
                />
              </div>
            ) : (
              <div className="relative overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950">
                {actualHasVideo && stream ? (
                  <video
                    ref={videoPreviewRef}
                    autoPlay
                    muted
                    playsInline
                    className="aspect-video w-full bg-black object-cover"
                  />
                ) : (
                  <div className="flex h-44 flex-col items-center justify-center gap-3 bg-gradient-to-b from-zinc-900/50 to-zinc-950">
                    <div
                      className={`flex h-14 w-14 items-center justify-center rounded-full ${
                        status === 'recording'
                          ? 'animate-pulse bg-rose-500/20 text-rose-400 ring-4 ring-rose-500/20'
                          : 'bg-indigo-500/15 text-indigo-400'
                      }`}
                    >
                      <Mic className="h-6 w-6" />
                    </div>
                    <p className="text-xs text-zinc-400">
                      {status === 'initializing'
                        ? 'Initializing microphone...'
                        : status === 'recording'
                          ? 'Recording mock interview...'
                          : 'Microphone ready'}
                    </p>
                  </div>
                )}

                <div className="absolute left-3 top-3 flex items-center gap-2 rounded-full border border-zinc-700/70 bg-zinc-950/85 px-3 py-1 text-xs font-mono text-zinc-100 backdrop-blur">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      status === 'recording' ? 'animate-pulse bg-rose-500' : 'bg-zinc-500'
                    }`}
                  />
                  <span>{formatDuration(durationMs)}</span>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between pt-1">
              <Button variant="ghost" size="sm" onClick={() => handleRequestClose(false)}>
                Cancel
              </Button>

              <div className="flex items-center gap-2">
                {status === 'previewing' && (
                  <Button variant="danger" size="md" onClick={startRecording}>
                    <Circle className="h-3.5 w-3.5 fill-current" />
                    Start Recording
                  </Button>
                )}

                {status === 'recording' && (
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() => {
                      stopPromptPlayback();
                      stopRecording();
                    }}
                  >
                    <Square className="h-3.5 w-3.5 fill-current text-rose-400" />
                    Stop Recording
                  </Button>
                )}

                {status === 'stopped' && recordedResult && (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void startPreview()}
                      disabled={isSaving}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Re-record
                    </Button>
                    <Button
                      variant="primary"
                      size="md"
                      onClick={() => void handleSave()}
                      disabled={isSaving}
                    >
                      <Save className="h-4 w-4" />
                      {isSaving ? 'Saving...' : 'Save Interview'}
                    </Button>
                  </>
                )}
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showDiscardConfirm} onOpenChange={setShowDiscardConfirm}>
        <DialogContent
          title="Discard Recording?"
          description="You have an unsaved mock interview recording. Are you sure you want to discard it?"
          className="max-w-md"
        >
          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setShowDiscardConfirm(false)}>
              Keep Recording
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => {
                setShowDiscardConfirm(false);
                onOpenChange(false);
              }}
            >
              Discard
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
