import * as DialogPrimitive from '@radix-ui/react-dialog';
import {
  AudioLines,
  Check,
  Copy,
  FileText,
  Maximize2,
  Minimize2,
  Pencil,
  PlayCircle,
  Star,
  StickyNote,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { resolveMediaBlob } from '../lib/mediaSource';
import { transcribeBlobOffline } from '../lib/offlineTranscriber';
import { cn, formatDate, formatDuration } from '../lib/utils';
import { MediaPlayer } from './MediaPlayer';
import { Button } from './ui/Button';
import { Dialog, DialogContent } from './ui/Dialog';

type PendingUnsavedNotesAction =
  | { kind: 'close-fullscreen'; itemId: string; draftNotes: string }
  | { kind: 'switch-item'; itemId: string; draftNotes: string };

export interface PlaybackItem {
  id: string;
  label?: string;
  notes?: string;
  transcript?: string;
  hasVideo: boolean;
  mediaBlob?: Blob;
  mediaUrl?: string;
  loadMediaBlob?: () => Promise<Blob>;
  durationMs: number;
  starred: boolean;
  createdAt: number;
}

interface PlaybackDetailsCardProps {
  item: PlaybackItem | null;
  defaultHeading: string;
  emptyTitle: string;
  emptySubtitle: string;
  subtitleTags?: string[];
  onToggleStar: (id: string) => void;
  onSaveNotes?: (id: string, notes: string) => Promise<void> | void;
  onSaveTranscript?: (id: string, transcript: string) => Promise<void> | void;
}

export function PlaybackDetailsCard({
  item,
  defaultHeading,
  emptyTitle,
  emptySubtitle,
  subtitleTags,
  onToggleStar,
  onSaveNotes,
  onSaveTranscript,
}: PlaybackDetailsCardProps) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isEditingNotes, setIsEditingNotes] = useState(false);
  const [draftNotes, setDraftNotes] = useState('');
  const [pendingUnsavedNotes, setPendingUnsavedNotes] =
    useState<PendingUnsavedNotesAction | null>(null);
  const [isSavingPendingNotes, setIsSavingPendingNotes] = useState(false);
  const [isEditingTranscript, setIsEditingTranscript] = useState(false);
  const [draftTranscript, setDraftTranscript] = useState('');
  const [copiedTranscript, setCopiedTranscript] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [transcribeStatus, setTranscribeStatus] = useState<string | null>(null);
  const [transcribeError, setTranscribeError] = useState<string | null>(null);

  const notesEditRef = useRef<{
    itemId: string;
    savedNotes: string;
    draftNotes: string;
    isEditing: boolean;
  } | null>(null);

  const hasUnsavedNotes = Boolean(item && isEditingNotes && draftNotes !== (item.notes ?? ''));

  useEffect(() => {
    const prev = notesEditRef.current;
    if (
      prev &&
      prev.itemId !== item?.id &&
      prev.isEditing &&
      prev.draftNotes !== prev.savedNotes
    ) {
      setPendingUnsavedNotes({
        kind: 'switch-item',
        itemId: prev.itemId,
        draftNotes: prev.draftNotes,
      });
    }

    setIsEditingNotes(false);
    setDraftNotes(item?.notes ?? '');
    setIsEditingTranscript(false);
    setDraftTranscript(item?.transcript ?? '');
    setCopiedTranscript(false);
    setTranscribeStatus(null);
    setTranscribeError(null);
  }, [item?.id]);

  useEffect(() => {
    if (!isEditingNotes) {
      setDraftNotes(item?.notes ?? '');
    }
  }, [item?.notes, isEditingNotes]);

  useEffect(() => {
    if (!isEditingTranscript) {
      setDraftTranscript(item?.transcript ?? '');
    }
  }, [item?.transcript, isEditingTranscript]);

  useEffect(() => {
    notesEditRef.current = item
      ? {
          itemId: item.id,
          savedNotes: item.notes ?? '',
          draftNotes,
          isEditing: isEditingNotes,
        }
      : null;
  }, [item, draftNotes, isEditingNotes]);

  useEffect(() => {
    if (!hasUnsavedNotes) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedNotes]);

  const handleFullscreenOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && hasUnsavedNotes && item) {
      setPendingUnsavedNotes({
        kind: 'close-fullscreen',
        itemId: item.id,
        draftNotes,
      });
      return;
    }
    setIsFullscreen(nextOpen);
  };

  const handleSavePendingNotes = async () => {
    if (!pendingUnsavedNotes || !onSaveNotes) {
      setPendingUnsavedNotes(null);
      return;
    }
    setIsSavingPendingNotes(true);
    try {
      await onSaveNotes(pendingUnsavedNotes.itemId, pendingUnsavedNotes.draftNotes);
      if (pendingUnsavedNotes.kind === 'close-fullscreen') {
        setIsEditingNotes(false);
        setIsFullscreen(false);
      }
      setPendingUnsavedNotes(null);
    } finally {
      setIsSavingPendingNotes(false);
    }
  };

  const handleDiscardPendingNotes = () => {
    if (pendingUnsavedNotes?.kind === 'close-fullscreen') {
      setDraftNotes(item?.notes ?? '');
      setIsEditingNotes(false);
      setIsFullscreen(false);
    }
    setPendingUnsavedNotes(null);
  };

  const unsavedNotesDialog = (
    <Dialog
      open={pendingUnsavedNotes !== null}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !isSavingPendingNotes) {
          if (pendingUnsavedNotes?.kind === 'switch-item') {
            handleDiscardPendingNotes();
          } else {
            setPendingUnsavedNotes(null);
          }
        }
      }}
    >
      <DialogContent
        title="Save Unsaved Notes?"
        description="You closed notes without saving or cancelling. Would you like to save your unsaved notes?"
        className="max-w-md z-[60]"
      >
        <div className="flex flex-wrap items-center justify-end gap-2">
          {pendingUnsavedNotes?.kind === 'close-fullscreen' && (
            <Button
              variant="ghost"
              size="sm"
              disabled={isSavingPendingNotes}
              onClick={() => setPendingUnsavedNotes(null)}
            >
              Keep Editing
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            disabled={isSavingPendingNotes}
            onClick={handleDiscardPendingNotes}
          >
            Discard
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={isSavingPendingNotes}
            onClick={() => void handleSavePendingNotes()}
          >
            <Check className="h-3.5 w-3.5" />
            {isSavingPendingNotes ? 'Saving...' : 'Save Notes'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );

  if (!item) {
    return (
      <>
        <div className="flex h-full min-h-[280px] flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/20 p-8 text-center">
          <PlayCircle className="h-10 w-10 text-zinc-600" />
          <p className="mt-3 text-sm font-medium text-zinc-300">{emptyTitle}</p>
          <p className="mt-1 max-w-xs text-xs text-zinc-500">{emptySubtitle}</p>
        </div>
        {unsavedNotesDialog}
      </>
    );
  }

  const handleSaveNotes = async () => {
    if (!onSaveNotes) return;
    await onSaveNotes(item.id, draftNotes);
    setIsEditingNotes(false);
  };

  const handleSaveTranscript = async () => {
    if (!onSaveTranscript) return;
    await onSaveTranscript(item.id, draftTranscript);
    setIsEditingTranscript(false);
  };

  const handleCopyTranscript = async () => {
    if (!item.transcript || !navigator.clipboard?.writeText) return;
    await navigator.clipboard.writeText(item.transcript);
    setCopiedTranscript(true);
    window.setTimeout(() => setCopiedTranscript(false), 1500);
  };

  const handleOfflineTranscribe = async () => {
    if (!onSaveTranscript) return;
    setIsTranscribing(true);
    setTranscribeError(null);
    setTranscribeStatus('Starting offline Whisper...');
    try {
      const blob = await resolveMediaBlob(item);
      const text = await transcribeBlobOffline(blob, setTranscribeStatus);
      setDraftTranscript(text);
      await onSaveTranscript(item.id, text);
      setTranscribeStatus(null);
    } catch (err) {
      setTranscribeError(err instanceof Error ? err.message : 'Offline transcription failed.');
      setTranscribeStatus(null);
    } finally {
      setIsTranscribing(false);
    }
  };

  const notesSection = (
    <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-3.5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <StickyNote className="h-4 w-4 text-indigo-400" />
          <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">Notes</h4>
        </div>

        {onSaveNotes && !isEditingNotes && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setDraftNotes(item.notes ?? '');
              setIsEditingNotes(true);
            }}
            aria-label="Edit notes"
          >
            <Pencil className="h-3.5 w-3.5" />
            <span>{item.notes ? 'Edit' : 'Add Notes'}</span>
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
                setDraftNotes(item.notes ?? '');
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
      ) : item.notes ? (
        <p className="max-h-36 overflow-y-auto whitespace-pre-wrap text-sm leading-relaxed text-zinc-300">
          {item.notes}
        </p>
      ) : (
        <p className="text-xs text-zinc-500">
          No notes yet. Click &ldquo;Add Notes&rdquo; to jot down feedback for this take.
        </p>
      )}
    </div>
  );

  const transcriptSection = (expanded: boolean) => (
    <div
      className={cn(
        'rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-3.5',
        expanded && 'flex h-full flex-col',
      )}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-indigo-400" />
          <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
            Transcript
          </h4>
        </div>

        <div className="flex items-center gap-1.5">
          {item.transcript && !isEditingTranscript && (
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
              {item.transcript && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={isTranscribing}
                  onClick={() => {
                    setDraftTranscript(item.transcript ?? '');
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

      {transcribeStatus && <p className="mb-2 text-xs text-indigo-300">{transcribeStatus}</p>}

      {transcribeError && (
        <p className="mb-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-200">
          {transcribeError}
        </p>
      )}

      {isEditingTranscript ? (
        <div className="flex flex-1 flex-col space-y-2">
          <textarea
            value={draftTranscript}
            onChange={(e) => setDraftTranscript(e.target.value)}
            rows={expanded ? 12 : 4}
            placeholder="Type or paste your transcript..."
            className="w-full flex-1 rounded-lg border border-zinc-700 bg-zinc-950 p-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          />
          <div className="flex items-center justify-end gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setDraftTranscript(item.transcript ?? '');
                setIsEditingTranscript(false);
              }}
            >
              Cancel
            </Button>
            <Button variant="primary" size="sm" onClick={() => void handleSaveTranscript()}>
              <Check className="h-3.5 w-3.5" />
              Save Transcript
            </Button>
          </div>
        </div>
      ) : item.transcript ? (
        <p
          className={cn(
            'overflow-y-auto whitespace-pre-wrap text-sm leading-relaxed text-zinc-300',
            expanded ? 'flex-1 max-h-[70vh]' : 'max-h-40',
          )}
        >
          {item.transcript}
        </p>
      ) : (
        <p className="text-xs text-zinc-500">
          {isTranscribing
            ? 'Generating offline transcript...'
            : 'No transcript yet. Offline transcription runs automatically after saving, or click "Transcribe" to retry.'}
        </p>
      )}
    </div>
  );

  const headerBar = (expanded: boolean) => (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h3 className="text-sm font-semibold text-zinc-100">{item.label || defaultHeading}</h3>
        <p className="text-xs text-zinc-400">
          Recorded {formatDate(item.createdAt)} • {formatDuration(item.durationMs)}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" onClick={() => onToggleStar(item.id)}>
          <Star
            className={`h-4 w-4 ${
              item.starred ? 'fill-amber-400 text-amber-400' : 'text-zinc-400'
            }`}
          />
          <span>{item.starred ? 'Starred' : 'Star'}</span>
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => handleFullscreenOpenChange(!expanded)}
          aria-label={expanded ? 'Exit full screen' : 'Full screen playback'}
        >
          {expanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          <span>{expanded ? 'Exit Full Screen' : 'Full Screen'}</span>
        </Button>
      </div>
    </div>
  );

  const tagsRow = subtitleTags && subtitleTags.length > 0 && (
    <div className="mb-3 flex flex-wrap gap-1.5">
      {subtitleTags.map((tag, idx) => (
        <span
          key={`${tag}-${idx}`}
          className="rounded-md border border-zinc-800 bg-zinc-950/70 px-2 py-0.5 text-[11px] text-zinc-400"
        >
          {idx + 1}. {tag}
        </span>
      ))}
    </div>
  );

  return (
    <>
      <div className="flex h-full flex-col rounded-2xl border border-zinc-800/90 bg-zinc-900/40 p-4 sm:p-5">
        {headerBar(false)}
        {tagsRow}

        <MediaPlayer
          key={item.id}
          blob={item.mediaBlob}
          src={item.mediaUrl}
          hasVideo={item.hasVideo}
          durationMs={item.durationMs}
          title={`${defaultHeading} • ${formatDate(item.createdAt)}`}
        />

        <div className="mt-4 space-y-4">
          {notesSection}
          {transcriptSection(false)}
        </div>
      </div>

      {/* Full Screen Playback Overlay: Video + Notes underneath (left), Transcript to the side (right) */}
      <DialogPrimitive.Root open={isFullscreen} onOpenChange={handleFullscreenOpenChange}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md" />
          <DialogPrimitive.Content
            aria-label="Full screen playback"
            className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-zinc-950 p-4 sm:p-6 focus:outline-none"
          >
            <DialogPrimitive.Title className="sr-only">
              {item.label || defaultHeading}
            </DialogPrimitive.Title>
            <DialogPrimitive.Description className="sr-only">
              Full screen response playback with notes underneath and transcript to the side.
            </DialogPrimitive.Description>

            <div className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col">
              {headerBar(true)}
              {tagsRow}

              <div className="grid flex-1 grid-cols-1 gap-5 lg:grid-cols-12">
                {/* Left / Main: Video + Notes underneath */}
                <div className="flex flex-col gap-4 lg:col-span-8">
                  <MediaPlayer
                    key={`${item.id}-fs`}
                    blob={item.mediaBlob}
                    src={item.mediaUrl}
                    hasVideo={item.hasVideo}
                    durationMs={item.durationMs}
                    title={`${defaultHeading} • ${formatDate(item.createdAt)}`}
                    expanded
                  />
                  {notesSection}
                </div>

                {/* Right: Transcript to the side */}
                <div className="lg:col-span-4">{transcriptSection(true)}</div>
              </div>
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>

      {unsavedNotesDialog}
    </>
  );
}
