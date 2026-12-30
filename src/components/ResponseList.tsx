import * as ScrollArea from '@radix-ui/react-scroll-area';
import {
  ArrowDownAZ,
  Calendar,
  Check,
  CheckSquare,
  Mic,
  Pencil,
  Star,
  Trash2,
  Video,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { cn, formatDate, formatDuration } from '../lib/utils';
import { Button } from './ui/Button';
import { Checkbox } from './ui/Checkbox';

export type ResponseSortMode = 'date' | 'alphabet' | 'star';

export interface ResponseListItem {
  id: string;
  label?: string;
  hasVideo: boolean;
  durationMs: number;
  starred: boolean;
  createdAt: number;
}

interface ResponseListProps {
  responses: ResponseListItem[];
  selectedResponseId: string | null;
  checkedResponseIds: string[];
  heading?: string;
  untitledLabel?: string;
  emptyTitle?: string;
  emptySubtitle?: string;
  onSelectResponse: (id: string) => void;
  onRenameResponse?: (id: string, label: string) => Promise<void> | void;
  onToggleStar: (id: string) => void;
  onToggleCheck: (id: string) => void;
  onSelectAllUnstarred: () => void;
  onClearSelection: () => void;
  onDeleteSelected: () => void;
}

export function ResponseList({
  responses,
  selectedResponseId,
  checkedResponseIds,
  heading = 'Responses',
  untitledLabel = 'Untitled Response',
  emptyTitle = 'No responses recorded yet',
  emptySubtitle = 'Click "Create Response" above to record your first take.',
  onSelectResponse,
  onRenameResponse,
  onToggleStar,
  onToggleCheck,
  onSelectAllUnstarred,
  onClearSelection,
  onDeleteSelected,
}: ResponseListProps) {
  const [sortBy, setSortBy] = useState<ResponseSortMode>('date');
  const [starredOnly, setStarredOnly] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftLabel, setDraftLabel] = useState('');

  const checkedCount = checkedResponseIds.length;
  const unstarredCount = responses.filter((r) => !r.starred).length;

  const visibleResponses = useMemo(() => {
    const filtered = starredOnly ? responses.filter((r) => r.starred) : responses;
    return [...filtered].sort((a, b) => {
      if (sortBy === 'alphabet') {
        const labelA = (a.label || untitledLabel).toLowerCase();
        const labelB = (b.label || untitledLabel).toLowerCase();
        const cmp = labelA.localeCompare(labelB);
        return cmp !== 0 ? cmp : b.createdAt - a.createdAt;
      }
      if (sortBy === 'star') {
        if (a.starred !== b.starred) return a.starred ? -1 : 1;
        return b.createdAt - a.createdAt;
      }
      return b.createdAt - a.createdAt;
    });
  }, [responses, sortBy, starredOnly, untitledLabel]);

  const startEditing = (resp: ResponseListItem) => {
    setEditingId(resp.id);
    setDraftLabel(resp.label ?? '');
  };

  const commitLabel = async (id: string) => {
    if (onRenameResponse) {
      await onRenameResponse(id, draftLabel);
    }
    setEditingId(null);
  };

  return (
    <div className="flex h-full flex-col rounded-2xl border border-zinc-800/90 bg-zinc-900/40 overflow-hidden">
      {/* Header & Bulk Actions */}
      <div className="flex flex-col gap-2.5 border-b border-zinc-800/80 px-4 py-3 bg-zinc-900/70">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">
              {heading} ({visibleResponses.length}
              {starredOnly ? ` of ${responses.length}` : ''})
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              onClick={onSelectAllUnstarred}
              disabled={unstarredCount === 0}
              title="Select all unstarred responses"
            >
              <CheckSquare className="h-3.5 w-3.5" />
              <span>Select Unstarred</span>
            </Button>

            {checkedCount > 0 && (
              <>
                <Button variant="ghost" size="sm" onClick={onClearSelection}>
                  Clear ({checkedCount})
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={onDeleteSelected}
                  aria-label="Delete selected responses"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete ({checkedCount})</span>
                </Button>
              </>
            )}
          </div>
        </div>

        {/* Sort & Filter Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center rounded-lg border border-zinc-800 bg-zinc-950/70 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setSortBy('date')}
              aria-label="Sort by date"
              className={cn(
                'inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium transition-colors cursor-pointer',
                sortBy === 'date'
                  ? 'bg-indigo-600/25 text-indigo-200'
                  : 'text-zinc-400 hover:text-zinc-200',
              )}
            >
              <Calendar className="h-3 w-3" />
              Date
            </button>
            <button
              type="button"
              onClick={() => setSortBy('alphabet')}
              aria-label="Sort alphabetically"
              className={cn(
                'inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium transition-colors cursor-pointer',
                sortBy === 'alphabet'
                  ? 'bg-indigo-600/25 text-indigo-200'
                  : 'text-zinc-400 hover:text-zinc-200',
              )}
            >
              <ArrowDownAZ className="h-3 w-3" />
              A–Z
            </button>
            <button
              type="button"
              onClick={() => setSortBy('star')}
              aria-label="Sort by starred"
              className={cn(
                'inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium transition-colors cursor-pointer',
                sortBy === 'star'
                  ? 'bg-indigo-600/25 text-indigo-200'
                  : 'text-zinc-400 hover:text-zinc-200',
              )}
            >
              <Star className="h-3 w-3" />
              Star
            </button>
          </div>

          <button
            type="button"
            onClick={() => setStarredOnly((prev) => !prev)}
            aria-pressed={starredOnly}
            className={cn(
              'inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
              starredOnly
                ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                : 'border-zinc-800 bg-zinc-950/70 text-zinc-400 hover:text-zinc-200',
            )}
          >
            <Star className={cn('h-3 w-3', starredOnly && 'fill-amber-400 text-amber-400')} />
            <span>Starred Only</span>
          </button>
        </div>
      </div>

      {/* Scrollable List */}
      {visibleResponses.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
          <p className="text-sm font-medium text-zinc-300">
            {responses.length === 0 ? emptyTitle : 'No starred items'}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            {responses.length === 0
              ? emptySubtitle
              : 'Star an item or disable the Starred Only filter.'}
          </p>
        </div>
      ) : (
        <ScrollArea.Root className="flex-1 overflow-hidden">
          <ScrollArea.Viewport className="h-full max-h-[420px] w-full p-2">
            <div className="space-y-1.5">
              {visibleResponses.map((resp) => {
                const isSelected = resp.id === selectedResponseId;
                const isChecked = checkedResponseIds.includes(resp.id);
                const isEditing = editingId === resp.id;
                const displayTitle = resp.label || untitledLabel;

                return (
                  <div
                    key={resp.id}
                    className={cn(
                      'group flex items-center gap-2.5 rounded-xl border px-3 py-2.5 transition-all',
                      isSelected
                        ? 'border-indigo-500/60 bg-indigo-600/15'
                        : 'border-zinc-800/70 bg-zinc-950/40 hover:border-zinc-700 hover:bg-zinc-900/70',
                    )}
                  >
                    <Checkbox
                      checked={isChecked}
                      onCheckedChange={() => onToggleCheck(resp.id)}
                      ariaLabel={`Select ${displayTitle} from ${formatDate(resp.createdAt)}`}
                    />

                    {isEditing ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void commitLabel(resp.id);
                        }}
                        className="flex min-w-0 flex-1 items-center gap-1.5"
                      >
                        <input
                          type="text"
                          value={draftLabel}
                          onChange={(e) => setDraftLabel(e.target.value)}
                          placeholder="Add response label..."
                          autoFocus
                          className="min-w-0 flex-1 rounded-md border border-indigo-500 bg-zinc-950 px-2 py-1 text-xs text-zinc-100 focus:outline-none"
                        />
                        <button
                          type="submit"
                          aria-label="Save response label"
                          className="rounded-md bg-indigo-600 p-1 text-white hover:bg-indigo-500 cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSelectResponse(resp.id)}
                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer"
                      >
                        <div
                          className={cn(
                            'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                            isSelected
                              ? 'bg-indigo-500/25 text-indigo-300'
                              : 'bg-zinc-800 text-zinc-400',
                          )}
                        >
                          {resp.hasVideo ? (
                            <Video className="h-4 w-4" />
                          ) : (
                            <Mic className="h-4 w-4" />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <p
                            className={cn(
                              'truncate text-sm font-medium',
                              resp.label ? 'text-zinc-100' : 'text-zinc-400 italic',
                            )}
                          >
                            {displayTitle}
                          </p>
                          <p className="truncate text-[11px] text-zinc-500">
                            {formatDate(resp.createdAt)} •{' '}
                            {resp.hasVideo ? 'Video + Audio' : 'Audio only'} •{' '}
                            {formatDuration(resp.durationMs)}
                          </p>
                        </div>
                      </button>
                    )}

                    {onRenameResponse && !isEditing && (
                      <button
                        type="button"
                        onClick={() => startEditing(resp)}
                        aria-label="Edit response label"
                        className="rounded-lg p-1.5 text-zinc-500 opacity-70 hover:bg-zinc-800 hover:text-zinc-200 hover:opacity-100 transition-colors cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onToggleStar(resp.id)}
                      aria-label={resp.starred ? 'Unstar response' : 'Star response'}
                      className={cn(
                        'rounded-lg p-1.5 transition-colors cursor-pointer',
                        resp.starred
                          ? 'text-amber-400 hover:bg-amber-400/10'
                          : 'text-zinc-500 hover:bg-zinc-800 hover:text-zinc-300',
                      )}
                    >
                      <Star
                        className={cn('h-4 w-4', resp.starred && 'fill-amber-400 text-amber-400')}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          </ScrollArea.Viewport>
          <ScrollArea.Scrollbar
            orientation="vertical"
            className="flex w-2 touch-none select-none p-0.5"
          >
            <ScrollArea.Thumb className="relative flex-1 rounded-full bg-zinc-700" />
          </ScrollArea.Scrollbar>
        </ScrollArea.Root>
      )}
    </div>
  );
}
