import * as ScrollArea from '@radix-ui/react-scroll-area';
import { CheckSquare, Mic, Star, Trash2, Video } from 'lucide-react';
import { cn, formatDate, formatDuration } from '../lib/utils';
import type { InterviewResponse } from '../types';
import { Button } from './ui/Button';
import { Checkbox } from './ui/Checkbox';

interface ResponseListProps {
  responses: InterviewResponse[];
  selectedResponseId: string | null;
  checkedResponseIds: string[];
  onSelectResponse: (id: string) => void;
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
  onSelectResponse,
  onToggleStar,
  onToggleCheck,
  onSelectAllUnstarred,
  onClearSelection,
  onDeleteSelected,
}: ResponseListProps) {
  const checkedCount = checkedResponseIds.length;
  const unstarredCount = responses.filter((r) => !r.starred).length;

  return (
    <div className="flex h-full flex-col rounded-2xl border border-zinc-800/90 bg-zinc-900/40 overflow-hidden">
      {/* Header & Bulk Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 px-4 py-3 bg-zinc-900/70">
        <div>
          <h3 className="text-sm font-semibold text-zinc-100">
            Responses ({responses.length})
          </h3>
          <p className="text-[11px] text-zinc-500">Sorted by date (newest first)</p>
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

      {/* Scrollable List */}
      {responses.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
          <p className="text-sm font-medium text-zinc-300">No responses recorded yet</p>
          <p className="mt-1 text-xs text-zinc-500">
            Click &ldquo;Create Response&rdquo; above to record your first take.
          </p>
        </div>
      ) : (
        <ScrollArea.Root className="flex-1 overflow-hidden">
          <ScrollArea.Viewport className="h-full max-h-[420px] w-full p-2">
            <div className="space-y-1.5">
              {responses.map((resp) => {
                const isSelected = resp.id === selectedResponseId;
                const isChecked = checkedResponseIds.includes(resp.id);

                return (
                  <div
                    key={resp.id}
                    className={cn(
                      'group flex items-center gap-3 rounded-xl border px-3 py-2.5 transition-all',
                      isSelected
                        ? 'border-indigo-500/60 bg-indigo-600/15'
                        : 'border-zinc-800/70 bg-zinc-950/40 hover:border-zinc-700 hover:bg-zinc-900/70',
                    )}
                  >
                    <Checkbox
                      checked={isChecked}
                      onCheckedChange={() => onToggleCheck(resp.id)}
                      ariaLabel={`Select response from ${formatDate(resp.createdAt)}`}
                    />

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
                        <p className="truncate text-sm font-medium text-zinc-200">
                          {formatDate(resp.createdAt)}
                        </p>
                        <p className="text-xs text-zinc-500">
                          {resp.hasVideo ? 'Video + Audio' : 'Audio only'} •{' '}
                          {formatDuration(resp.durationMs)}
                        </p>
                      </div>
                    </button>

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
