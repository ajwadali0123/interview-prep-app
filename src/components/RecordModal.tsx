import {
  AlertTriangle,
  AudioLines,
  Circle,
  Mic,
  RotateCcw,
  Save,
  Square,
  Video,
  Volume2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useMediaRecorder } from '../hooks/useMediaRecorder';
import { transcribeBlobOffline } from '../lib/offlineTranscriber';
import { formatDuration } from '../lib/utils';
import { useAppStore } from '../store/useAppStore';
import type { Question } from '../types';
import { MediaPlayer } from './MediaPlayer';
import { Button } from './ui/Button';
import { Dialog, DialogContent } from './ui/Dialog';
import { Switch } from './ui/Switch';

export interface RecordSavePayload {
  title?: string;
  label?: string;
  transcript?: string;
  blob: Blob;
  mimeType: string;
  durationMs: number;
  hasVideo: boolean;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstanceLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface RecordModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: 'question' | 'edit-question' | 'response';
  questionTitle?: string;
  question?: Question | null;
  onSave: (payload: RecordSavePayload) => Promise<void>;
}

export function RecordModal({
  open,
  onOpenChange,
  mode,
  questionTitle,
  question,
  onSave,
}: RecordModalProps) {
  const audioInputId = useAppStore((s) => s.audioInputId);
  const videoInputId = useAppStore((s) => s.videoInputId);
  const noiseSuppressionEnabled = useAppStore((s) => s.noiseSuppressionEnabled);
  const recordSystemAudio = useAppStore((s) => s.recordSystemAudio);

  const [title, setTitle] = useState('');
  // Questions: audio + optional video (default off so it's optional, toggleable on).
  // Responses: default microphone + camera (default on).
  const [enableVideo, setEnableVideo] = useState(mode === 'response');
  const [readyForPreview, setReadyForPreview] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const [showQuestionPlayer, setShowQuestionPlayer] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [transcribeStatus, setTranscribeStatus] = useState<string | null>(null);

  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);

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

  useEffect(() => {
    if (open) {
      setTitle(mode === 'edit-question' ? (question?.title ?? '') : '');
      setEnableVideo(
        mode === 'response' ? true : mode === 'edit-question' ? Boolean(question?.hasVideo) : false,
      );
      setTranscript('');
      setShowDiscardConfirm(false);
      setShowQuestionPlayer(false);
      setReadyForPreview(true);
    } else {
      setReadyForPreview(false);
      setShowDiscardConfirm(false);
      setShowQuestionPlayer(false);
      setTranscript('');
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore speech recognition stop errors
      }
      recognitionRef.current = null;
      reset();
    }
  }, [open, mode, question, reset]);

  useEffect(() => {
    if (mode !== 'response') return;
    if (status === 'recording') {
      const win = window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionInstanceLike;
        webkitSpeechRecognition?: new () => SpeechRecognitionInstanceLike;
      };
      const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
      if (!SpeechRec) return;

      try {
        const rec = new SpeechRec();
        rec.continuous = true;
        rec.interimResults = false;
        rec.lang = navigator.language || 'en-US';
        rec.onresult = (event) => {
          let appended = '';
          for (let i = event.resultIndex; i < event.results.length; i += 1) {
            const result = event.results[i];
            if (result?.isFinal && result[0]?.transcript) {
              appended += `${result[0].transcript.trim()} `;
            }
          }
          if (appended) {
            setTranscript((prev) => `${prev}${appended}`.trimStart());
          }
        };
        rec.onerror = () => {
          // Best-effort transcription; ignore unsupported/offline errors
        };
        rec.start();
        recognitionRef.current = rec;
      } catch {
        // Ignore if speech recognition cannot start
      }
    } else if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
  }, [status, mode]);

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

  const isQuestionMode = mode === 'question' || mode === 'edit-question';

  const handleSave = async () => {
    if (!recordedResult) return;
    setIsSaving(true);
    try {
      await onSave({
        title: isQuestionMode ? title.trim() || 'Untitled Question' : undefined,
        label: mode === 'response' ? title.trim() || undefined : undefined,
        transcript: mode === 'response' ? transcript.trim() || undefined : undefined,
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

  const handleConfirmDiscard = () => {
    setShowDiscardConfirm(false);
    onOpenChange(false);
  };

  const modalTitle =
    mode === 'edit-question'
      ? 'Re-record Question'
      : mode === 'question'
        ? 'Record New Question'
        : `Record Response${questionTitle ? `: ${questionTitle}` : ''}`;

  const modalDesc =
    mode === 'edit-question'
      ? 'Record a new audio (or optional video) prompt. Existing responses will be kept.'
      : mode === 'question'
        ? 'Give your question a title and record an audio (or optional video) prompt.'
        : 'Recording with your configured microphone and camera.';

  return (
    <>
      <Dialog open={open} onOpenChange={handleRequestClose}>
        <DialogContent title={modalTitle} description={modalDesc} className="max-w-2xl">
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="question-title-input" className="text-xs font-medium text-zinc-300">
              {isQuestionMode ? 'Question Title' : 'Response Label (Optional)'}
            </label>
            <input
              id="question-title-input"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                isQuestionMode
                  ? 'e.g., Tell me about a challenging system design...'
                  : 'e.g., STAR method take, Concise version...'
              }
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            />
          </div>

          {mode === 'response' && question && (
            <div className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-950/60 px-3.5 py-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <Volume2 className="h-4 w-4 shrink-0 text-indigo-400" />
                  <span className="truncate text-sm font-medium text-zinc-200">
                    Question Audio
                  </span>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowQuestionPlayer((prev) => !prev)}
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  {showQuestionPlayer ? 'Hide Question' : 'Play Question'}
                </Button>
              </div>
              {showQuestionPlayer && (
                <MediaPlayer
                  blob={question.mediaBlob}
                  src={question.mediaUrl}
                  hasVideo={question.hasVideo}
                  durationMs={question.durationMs}
                  title={question.title}
                  compact
                />
              )}
            </div>
          )}

          {/* Optional video toggle (available before recording starts) */}
          <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950/60 px-3.5 py-2.5">
            <div className="flex items-center gap-2.5">
              <Video className="h-4 w-4 text-indigo-400" />
              <div>
                <p className="text-sm font-medium text-zinc-200">Include Camera Video</p>
                <p className="text-xs text-zinc-500">
                  {isQuestionMode
                    ? 'Optional for questions — audio is always recorded'
                    : 'Uses your default or selected camera from Settings'}
                </p>
              </div>
            </div>
            <Switch
              checked={enableVideo}
              onCheckedChange={setEnableVideo}
              disabled={status === 'recording' || status === 'stopped'}
            />
          </div>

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

          {/* Live Preview or Recorded Playback */}
          {status === 'stopped' && recordedResult ? (
            <div className="space-y-2">
              <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
                Preview Recording ({formatDuration(recordedResult.durationMs)})
              </p>
              <MediaPlayer
                blob={recordedResult.blob}
                hasVideo={recordedResult.hasVideo}
                durationMs={recordedResult.durationMs}
                title={isQuestionMode ? title || 'Question Prompt' : 'Your Response'}
                compact
              />
              {mode === 'response' && (
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="response-transcript-input"
                      className="text-xs font-medium text-zinc-400"
                    >
                      Transcript (Optional)
                    </label>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isTranscribing}
                      onClick={() => {
                        setIsTranscribing(true);
                        setTranscribeStatus('Starting offline Whisper...');
                        void transcribeBlobOffline(recordedResult.blob, setTranscribeStatus)
                          .then((text) => {
                            setTranscript(text);
                            setTranscribeStatus(null);
                          })
                          .catch((err) => {
                            setTranscribeStatus(
                              err instanceof Error ? err.message : 'Transcription failed.',
                            );
                          })
                          .finally(() => setIsTranscribing(false));
                      }}
                    >
                      <AudioLines className="h-3.5 w-3.5" />
                      <span>{isTranscribing ? 'Transcribing...' : 'Auto-Transcribe'}</span>
                    </Button>
                  </div>
                  {transcribeStatus && (
                    <p className="text-[11px] text-indigo-300">{transcribeStatus}</p>
                  )}
                  <textarea
                    id="response-transcript-input"
                    rows={3}
                    value={transcript}
                    onChange={(e) => setTranscript(e.target.value)}
                    placeholder="Click Auto-Transcribe (offline Whisper) or type/paste notes..."
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 p-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                  />
                </div>
              )}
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
                        ? 'Recording audio...'
                        : 'Microphone ready'}
                  </p>
                </div>
              )}

              {/* Recording Timer Badge */}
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

          {/* Controls */}
          <div className="flex items-center justify-between pt-1">
            <Button variant="ghost" size="sm" onClick={() => handleRequestClose(false)}>
              Cancel
            </Button>

            <div className="flex items-center gap-2">
              {status === 'idle' && error && (
                <Button variant="outline" size="md" onClick={() => void startPreview()}>
                  <RotateCcw className="h-3.5 w-3.5" />
                  Retry Mic & Camera
                </Button>
              )}

              {status === 'previewing' && (
                <Button variant="danger" size="md" onClick={startRecording}>
                  <Circle className="h-3.5 w-3.5 fill-current" />
                  Start Recording
                </Button>
              )}

              {status === 'recording' && (
                <Button variant="secondary" size="md" onClick={stopRecording}>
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
                    {isSaving
                      ? 'Saving...'
                      : mode === 'edit-question'
                        ? 'Update Question'
                        : mode === 'question'
                          ? 'Save Question'
                          : 'Save Response'}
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
          description={
            status === 'recording'
              ? 'You are currently recording. Closing now will stop and discard your recording.'
              : 'You have an unsaved recording. Are you sure you want to discard it?'
          }
          className="max-w-md"
        >
          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setShowDiscardConfirm(false)}>
              Keep Recording
            </Button>
            <Button variant="danger" size="sm" onClick={handleConfirmDiscard}>
              Discard
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
