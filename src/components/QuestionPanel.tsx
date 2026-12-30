import {
  AudioLines,
  Check,
  Copy,
  Download,
  FileText,
  Pencil,
  PlayCircle,
  RotateCcw,
  Star,
  StickyNote,
  Trash2,
  Video,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { transcribeBlobOffline } from '../lib/offlineTranscriber';
import { formatDate, formatDuration } from '../lib/utils';
import type { InterviewResponse, Question } from '../types';
import { MediaPlayer } from './MediaPlayer';
import { ResponseList } from './ResponseList';
import { Button } from './ui/Button';

interface QuestionPanelProps {
  question: Question;
  responses: InterviewResponse[];
  selectedResponseId: string | null;
  checkedResponseIds: string[];
  onRenameQuestion: (title: string) => Promise<void>;
  onRerecordQuestion?: () => void;
  onExportQuestion?: () => Promise<void> | void;
  onDeleteQuestion: () => Promise<void>;
  onCreateResponse: () => void;
  onSelectResponse: (id: string) => void;
  onRenameResponse?: (id: string, label: string) => Promise<void> | void;
  onSaveNotes?: (id: string, notes: string) => Promise<void> | void;
  onSaveTranscript?: (id: string, transcript: string) => Promise<void> | void;
  onToggleStar: (id: string) => void;
  onToggleCheck: (id: string) => void;
  onSelectAllUnstarred: () => void;
  onClearSelection: () => void;
  onDeleteSelected: () => void;
}

export function QuestionPanel({
  question,
  responses,
  selectedResponseId,
  checkedResponseIds,
  onRenameQuestion,
  onRerecordQuestion,
  onExportQuestion,
  onDeleteQuestion,
  onCreateResponse,
  onSelectResponse,
  onRenameResponse,
  onSaveNotes,
  onSaveTranscript,
  onToggleStar,
  onToggleCheck,
  onSelectAllUnstarred,
  onClearSelection,
  onDeleteSelected,
}: QuestionPanelProps) {
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(question.title);
  const [isEditingNotes, setIsEditingNotes] = useState(false);
  const [draftNotes, setDraftNotes] = useState('');
  const [isEditingTranscript, setIsEditingTranscript] = useState(false);
  const [draftTranscript, setDraftTranscript] = useState('');
  const [copiedTranscript, setCopiedTranscript] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [transcribeStatus, setTranscribeStatus] = useState<string | null>(null);
  const [transcribeError, setTranscribeError] = useState<string | null>(null);

  useEffect(() => {
    setDraftTitle(question.title);
    setIsEditingTitle(false);
  }, [question.id, question.title]);

  const handleSaveTitle = async () => {
    const trimmed = draftTitle.trim();
    if (trimmed && trimmed !== question.title) {
      await onRenameQuestion(trimmed);
    } else {
      setDraftTitle(question.title);
    }
    setIsEditingTitle(false);
  };

  const selectedResponse =
    responses.find((r) => r.id === selectedResponseId) ?? responses[0] ?? null;

  useEffect(() => {
    setIsEditingNotes(false);
    setDraftNotes(selectedResponse?.notes ?? '');
    setIsEditingTranscript(false);
    setDraftTranscript(selectedResponse?.transcript ?? '');
    setCopiedTranscript(false);
    setTranscribeStatus(null);
    setTranscribeError(null);
  }, [selectedResponse?.id, selectedResponse?.notes, selectedResponse?.transcript]);

  const handleOfflineTranscribe = async () => {
    if (!selectedResponse || !onSaveTranscript) return;
    setIsTranscribing(true);
    setTranscribeError(null);
    setTranscribeStatus('Starting offline Whisper...');
    try {
      const text = await transcribeBlobOffline(selectedResponse.mediaBlob, setTranscribeStatus);
      setDraftTranscript(text);
      await onSaveTranscript(selectedResponse.id, text);
      setTranscribeStatus(null);
    } catch (err) {
      setTranscribeError(err instanceof Error ? err.message : 'Offline transcription failed.');
      setTranscribeStatus(null);
    } finally {
      setIsTranscribing(false);
    }
  };

  const handleSaveNotes = async () => {
    if (!selectedResponse || !onSaveNotes) return;
    await onSaveNotes(selectedResponse.id, draftNotes);
    setIsEditingNotes(false);
  };

  const handleSaveTranscript = async () => {
    if (!selectedResponse || !onSaveTranscript) return;
    await onSaveTranscript(selectedResponse.id, draftTranscript);
    setIsEditingTranscript(false);
  };

  const handleCopyTranscript = async () => {
    if (!selectedResponse?.transcript || !navigator.clipboard?.writeText) return;
    await navigator.clipboard.writeText(selectedResponse.transcript);
    setCopiedTranscript(true);
    window.setTimeout(() => setCopiedTranscript(false), 1500);
  };

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 p-4 sm:p-6">
      {/* Question Header & Prompt Player */}
      <section className="rounded-2xl border border-zinc-800/90 bg-zinc-900/40 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            {isEditingTitle ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSaveTitle();
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  autoFocus
                  className="w-full max-w-lg rounded-lg border border-indigo-500 bg-zinc-950 px-3 py-1.5 text-lg font-semibold text-zinc-100 focus:outline-none"
                />
                <Button type="submit" variant="primary" size="sm">
                  <Check className="h-4 w-4" />
                  Save
                </Button>
              </form>
            ) : (
              <div className="flex items-center gap-2">
                <h2 className="truncate text-xl font-semibold tracking-tight text-zinc-100">
                  {question.title}
                </h2>
                <button
                  type="button"
                  onClick={() => setIsEditingTitle(true)}
                  aria-label="Edit question title"
                  className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 transition-colors cursor-pointer"
                >
                  <Pencil className="h-4 w-4" />
                </button>
              </div>
            )}
            <p className="mt-1 text-xs text-zinc-500">
              Question recorded {formatDate(question.createdAt)} •{' '}
              {formatDuration(question.durationMs)}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {onRerecordQuestion && (
              <Button variant="outline" size="md" onClick={onRerecordQuestion}>
                <RotateCcw className="h-4 w-4" />
                <span>Re-record Question</span>
              </Button>
            )}
            {onExportQuestion && (
              <Button
                variant="outline"
                size="md"
                onClick={() => void onExportQuestion()}
                title="Export question and all responses"
              >
                <Download className="h-4 w-4" />
                <span>Export</span>
              </Button>
            )}
            <Button variant="primary" size="md" onClick={onCreateResponse}>
              <Video className="h-4 w-4" />
              <span>Create Response</span>
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => void onDeleteQuestion()}
              title="Delete question and all its responses"
              aria-label="Delete question"
              className="text-zinc-400 hover:text-rose-400"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="mt-4">
          <MediaPlayer
            blob={question.mediaBlob}
            hasVideo={question.hasVideo}
            durationMs={question.durationMs}
            title={`Question Prompt: ${question.title}`}
            compact
          />
        </div>
      </section>

      {/* Split View: Date-Sorted Response List + Response Media Player */}
      <section className="grid flex-1 grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <ResponseList
            responses={responses}
            selectedResponseId={selectedResponse?.id ?? null}
            checkedResponseIds={checkedResponseIds}
            onSelectResponse={onSelectResponse}
            onRenameResponse={onRenameResponse}
            onToggleStar={onToggleStar}
            onToggleCheck={onToggleCheck}
            onSelectAllUnstarred={onSelectAllUnstarred}
            onClearSelection={onClearSelection}
            onDeleteSelected={onDeleteSelected}
          />
        </div>

        <div className="lg:col-span-7">
          {selectedResponse ? (
            <div className="flex h-full flex-col rounded-2xl border border-zinc-800/90 bg-zinc-900/40 p-4 sm:p-5">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-zinc-100">
                    {selectedResponse.label || 'Response Playback'}
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Recorded {formatDate(selectedResponse.createdAt)} •{' '}
                    {formatDuration(selectedResponse.durationMs)}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onToggleStar(selectedResponse.id)}
                >
                  <Star
                    className={`h-4 w-4 ${
                      selectedResponse.starred
                        ? 'fill-amber-400 text-amber-400'
                        : 'text-zinc-400'
                    }`}
                  />
                  <span>{selectedResponse.starred ? 'Starred' : 'Star'}</span>
                </Button>
              </div>

              <MediaPlayer
                key={selectedResponse.id}
                blob={selectedResponse.mediaBlob}
                hasVideo={selectedResponse.hasVideo}
                durationMs={selectedResponse.durationMs}
                title={`Response • ${formatDate(selectedResponse.createdAt)}`}
              />

              {/* Response Notes */}
              <div className="mt-4 rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-3.5">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <StickyNote className="h-4 w-4 text-indigo-400" />
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
                      Notes
                    </h4>
                  </div>

                  {onSaveNotes && !isEditingNotes && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setDraftNotes(selectedResponse.notes ?? '');
                        setIsEditingNotes(true);
                      }}
                      aria-label="Edit notes"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>{selectedResponse.notes ? 'Edit' : 'Add Notes'}</span>
                    </Button>
                  )}
                </div>

                {isEditingNotes ? (
                  <div className="space-y-2">
                    <textarea
                      value={draftNotes}
                      onChange={(e) => setDraftNotes(e.target.value)}
                      rows={3}
                      placeholder="Write feedback, pacing notes, or things to improve..."
                      className="w-full rounded-lg border border-zinc-700 bg-zinc-950 p-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setDraftNotes(selectedResponse.notes ?? '');
                          setIsEditingNotes(false);
                        }}
                      >
                        Cancel
                      </Button>
                      <Button variant="primary" size="sm" onClick={() => void handleSaveNotes()}>
                        <Check className="h-3.5 w-3.5" />
                        Save Notes
                      </Button>
                    </div>
                  </div>
                ) : selectedResponse.notes ? (
                  <p className="max-h-36 overflow-y-auto whitespace-pre-wrap text-sm leading-relaxed text-zinc-300">
                    {selectedResponse.notes}
                  </p>
                ) : (
                  <p className="text-xs text-zinc-500">
                    No notes yet. Click &ldquo;Add Notes&rdquo; to jot down feedback for this take.
                  </p>
                )}
              </div>

              {/* Response Transcript */}
              <div className="mt-4 rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-3.5">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-indigo-400" />
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
                      Transcript
                    </h4>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {selectedResponse.transcript && !isEditingTranscript && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => void handleCopyTranscript()}
                        aria-label="Copy transcript"
                      >
                        {copiedTranscript ? (
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>{copiedTranscript ? 'Copied' : 'Copy'}</span>
                      </Button>
                    )}
                    {onSaveTranscript && !isEditingTranscript && (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={isTranscribing}
                          onClick={() => void handleOfflineTranscribe()}
                          aria-label="Transcribe offline"
                          title="Transcribe locally using open-source Whisper"
                        >
                          <AudioLines className="h-3.5 w-3.5" />
                          <span>{isTranscribing ? 'Transcribing...' : 'Transcribe'}</span>
                        </Button>
                        {selectedResponse.transcript && (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={isTranscribing}
                            onClick={() => {
                              setDraftTranscript(selectedResponse.transcript ?? '');
                              setIsEditingTranscript(true);
                            }}
                            aria-label="Edit transcript"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            <span>Edit</span>
                          </Button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {transcribeStatus && (
                  <p className="mb-2 text-xs text-indigo-300">{transcribeStatus}</p>
                )}

                {transcribeError && (
                  <p className="mb-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-200">
                    {transcribeError}
                  </p>
                )}

                {isEditingTranscript ? (
                  <div className="space-y-2">
                    <textarea
                      value={draftTranscript}
                      onChange={(e) => setDraftTranscript(e.target.value)}
                      rows={4}
                      placeholder="Type or paste your response transcript..."
                      className="w-full rounded-lg border border-zinc-700 bg-zinc-950 p-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setDraftTranscript(selectedResponse.transcript ?? '');
                          setIsEditingTranscript(false);
                        }}
                      >
                        Cancel
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => void handleSaveTranscript()}
                      >
                        <Check className="h-3.5 w-3.5" />
                        Save Transcript
                      </Button>
                    </div>
                  </div>
                ) : selectedResponse.transcript ? (
                  <p className="max-h-40 overflow-y-auto whitespace-pre-wrap text-sm leading-relaxed text-zinc-300">
                    {selectedResponse.transcript}
                  </p>
                ) : (
                  <p className="text-xs text-zinc-500">
                    {isTranscribing
                      ? 'Generating offline transcript...'
                      : 'No transcript yet. Offline transcription runs automatically after saving, or click "Transcribe" to retry.'}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="flex h-full min-h-[280px] flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/20 p-8 text-center">
              <PlayCircle className="h-10 w-10 text-zinc-600" />
              <p className="mt-3 text-sm font-medium text-zinc-300">
                Select a response to play it back
              </p>
              <p className="mt-1 max-w-xs text-xs text-zinc-500">
                Your audio and video recordings will appear here in the media player.
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
