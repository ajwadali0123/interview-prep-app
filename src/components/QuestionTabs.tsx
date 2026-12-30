import * as SelectPrimitive from '@radix-ui/react-select';
import { Check, ChevronDown, Mic, PlaySquare, Plus, Video } from 'lucide-react';
import { cn } from '../lib/utils';
import type { Question } from '../types';

interface QuestionTabsProps {
  questions: Question[];
  activeQuestionId: string | null;
  activeView?: 'questions' | 'mock-interview';
  onSelectQuestion: (id: string) => void;
  onNewQuestion: () => void;
  onOpenMockInterview?: () => void;
}

const NEW_QUESTION_VALUE = '__new_question__';

export function QuestionTabs({
  questions,
  activeQuestionId,
  activeView = 'questions',
  onSelectQuestion,
  onNewQuestion,
  onOpenMockInterview,
}: QuestionTabsProps) {
  const activeQuestion =
    questions.find((q) => q.id === activeQuestionId) ?? questions[0] ?? null;

  return (
    <div className="border-b border-zinc-800/80 bg-zinc-900/50 px-4 py-2 sm:px-6">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <span className="hidden text-xs font-medium text-zinc-400 sm:inline shrink-0">
            Questions ({questions.length})
          </span>

          <SelectPrimitive.Root
            value={activeQuestion?.id ?? ''}
            onValueChange={(val) => {
              if (val === NEW_QUESTION_VALUE) {
                onNewQuestion();
                return;
              }
              if (val) onSelectQuestion(val);
            }}
          >
            <SelectPrimitive.Trigger
              aria-label="Select Question"
              className={cn(
                'flex h-9 w-full max-w-md items-center justify-between gap-2 rounded-lg border border-zinc-700/80 bg-zinc-950/80 px-3 text-sm font-medium text-zinc-100',
                'hover:border-zinc-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/70 cursor-pointer',
              )}
            >
              <span className="flex min-w-0 items-center gap-2">
                {activeQuestion?.hasVideo ? (
                  <Video className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
                ) : (
                  <Mic className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
                )}
                <span className="truncate">
                  <SelectPrimitive.Value placeholder="Choose a question..." />
                </span>
              </span>
              <SelectPrimitive.Icon>
                <ChevronDown className="h-4 w-4 shrink-0 text-zinc-400" />
              </SelectPrimitive.Icon>
            </SelectPrimitive.Trigger>

            <SelectPrimitive.Portal>
              <SelectPrimitive.Content
                position="popper"
                sideOffset={6}
                className="z-[60] max-h-72 w-[var(--radix-select-trigger-width)] overflow-hidden rounded-xl border border-zinc-700 bg-zinc-900 p-1 shadow-2xl shadow-black/60"
              >
                <SelectPrimitive.Viewport className="max-h-70 overflow-y-auto p-0.5">
                  {questions.map((q) => (
                    <SelectPrimitive.Item
                      key={q.id}
                      value={q.id}
                      className="relative flex cursor-pointer select-none items-center gap-2 rounded-lg py-2 pl-8 pr-3 text-sm text-zinc-200 outline-none data-[highlighted]:bg-indigo-600/25 data-[highlighted]:text-zinc-50"
                    >
                      <span className="absolute left-2.5 flex h-3.5 w-3.5 items-center justify-center">
                        <SelectPrimitive.ItemIndicator>
                          <Check className="h-4 w-4 text-indigo-400" />
                        </SelectPrimitive.ItemIndicator>
                      </span>
                      {q.hasVideo ? (
                        <Video className="h-3.5 w-3.5 shrink-0 opacity-75" />
                      ) : (
                        <Mic className="h-3.5 w-3.5 shrink-0 opacity-75" />
                      )}
                      <span className="truncate">
                        <SelectPrimitive.ItemText>{q.title}</SelectPrimitive.ItemText>
                      </span>
                    </SelectPrimitive.Item>
                  ))}

                  <SelectPrimitive.Separator className="my-1 h-px bg-zinc-800" />
                  <SelectPrimitive.Item
                    value={NEW_QUESTION_VALUE}
                    className="relative flex cursor-pointer select-none items-center gap-2 rounded-lg py-2 pl-8 pr-3 text-sm font-medium text-indigo-300 outline-none data-[highlighted]:bg-indigo-600/25 data-[highlighted]:text-indigo-100"
                  >
                    <Plus className="h-3.5 w-3.5 shrink-0" />
                    <SelectPrimitive.ItemText>New Question</SelectPrimitive.ItemText>
                  </SelectPrimitive.Item>
                </SelectPrimitive.Viewport>
              </SelectPrimitive.Content>
            </SelectPrimitive.Portal>
          </SelectPrimitive.Root>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onOpenMockInterview && (
            <button
              type="button"
              onClick={onOpenMockInterview}
              className={cn(
                'inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                activeView === 'mock-interview'
                  ? 'border-indigo-500/70 bg-indigo-600/25 text-indigo-200'
                  : 'border-zinc-700 bg-zinc-950/60 text-zinc-200 hover:border-indigo-500/60 hover:text-indigo-300',
              )}
            >
              <PlaySquare className="h-3.5 w-3.5" />
              <span>Mock Interview</span>
            </button>
          )}
          <button
            type="button"
            onClick={onNewQuestion}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-dashed border-zinc-700 px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:border-indigo-500/60 hover:text-indigo-300 transition-colors cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Question</span>
          </button>
        </div>
      </div>
    </div>
  );
}
