import * as Tabs from '@radix-ui/react-tabs';
import { Mic, Plus, Video } from 'lucide-react';
import { cn } from '../lib/utils';
import type { Question } from '../types';

interface QuestionTabsProps {
  questions: Question[];
  activeQuestionId: string | null;
  onSelectQuestion: (id: string) => void;
  onNewQuestion: () => void;
}

export function QuestionTabs({
  questions,
  activeQuestionId,
  onSelectQuestion,
  onNewQuestion,
}: QuestionTabsProps) {
  return (
    <div className="border-b border-zinc-800/80 bg-zinc-900/50 px-4 sm:px-6">
      <Tabs.Root
        value={activeQuestionId ?? ''}
        onValueChange={(val) => {
          if (val) onSelectQuestion(val);
        }}
      >
        <Tabs.List
          aria-label="Recorded Questions"
          className="flex items-center gap-1.5 overflow-x-auto py-2 no-scrollbar"
        >
          {questions.map((q) => {
            const isActive = q.id === activeQuestionId;
            return (
              <Tabs.Trigger
                key={q.id}
                value={q.id}
                className={cn(
                  'group inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-all cursor-pointer',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/70',
                  isActive
                    ? 'bg-indigo-600/20 text-indigo-200 ring-1 ring-indigo-500/50 shadow-sm'
                    : 'text-zinc-400 hover:bg-zinc-800/70 hover:text-zinc-200',
                )}
              >
                {q.hasVideo ? (
                  <Video className="h-3.5 w-3.5 shrink-0 opacity-80" />
                ) : (
                  <Mic className="h-3.5 w-3.5 shrink-0 opacity-80" />
                )}
                <span className="max-w-[180px] truncate">{q.title}</span>
              </Tabs.Trigger>
            );
          })}

          <button
            type="button"
            onClick={onNewQuestion}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-dashed border-zinc-700 px-2.5 py-1.5 text-xs font-medium text-zinc-400 hover:border-indigo-500/60 hover:text-indigo-300 transition-colors cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Tab</span>
          </button>
        </Tabs.List>
      </Tabs.Root>
    </div>
  );
}
