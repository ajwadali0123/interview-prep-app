import { Check, Pencil, PlayCircle, RotateCcw, Star, Trash2, Video } from 'lucide-react';
import { useEffect, useState } from 'react';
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
  onDeleteQuestion: () => Promise<void>;
  onCreateResponse: () => void;
  onSelectResponse: (id: string) => void;
  onRenameResponse?: (id: string, label: string) => Promise<void> | void;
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
  onDeleteQuestion,
  onCreateResponse,
  onSelectResponse,
  onRenameResponse,
  onToggleStar,
  onToggleCheck,
  onSelectAllUnstarred,
  onClearSelection,
  onDeleteSelected,
}: QuestionPanelProps) {
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(question.title);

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
