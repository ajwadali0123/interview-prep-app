import {
  closestCenter,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowDown, ArrowUp, GripVertical, Mic, Video } from 'lucide-react';
import { useMemo, useState } from 'react';
import { cn } from '../lib/utils';
import type { MockInterview, Question } from '../types';
import { PlaybackDetailsCard } from './PlaybackDetailsCard';
import { ResponseList } from './ResponseList';
import { Button } from './ui/Button';
import { Checkbox } from './ui/Checkbox';

interface MockInterviewPanelProps {
  questions: Question[];
  orderedQuestionIds: string[];
  onChangeQuestionOrder: (ids: string[]) => void;
  mockInterviews: MockInterview[];
  selectedMockInterviewId: string | null;
  checkedMockInterviewIds: string[];
  onStartMockInterview: () => void;
  onSelectMockInterview: (id: string) => void;
  onRenameMockInterview: (id: string, label: string) => Promise<void>;
  onSaveMockInterviewNotes: (id: string, notes: string) => Promise<void>;
  onSaveMockInterviewTranscript: (id: string, transcript: string) => Promise<void>;
  onToggleStar: (id: string) => void;
  onToggleCheck: (id: string) => void;
  onSelectAllUnstarred: () => void;
  onClearSelection: () => void;
  onDeleteSelected: () => void;
}

function SortableQuestionRow({
  question,
  index,
  total,
  onToggleInclude,
  onMove,
}: {
  question: Question;
  index: number;
  total: number;
  onToggleInclude: (checked: boolean) => void;
  onMove: (delta: -1 | 1) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: question.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        'flex items-center justify-between gap-3 rounded-xl border px-3 py-2 transition-colors',
        isDragging
          ? 'border-dashed border-indigo-500/70 bg-indigo-500/10 opacity-45'
          : 'border-zinc-800/80 bg-zinc-950/60 hover:border-zinc-700/80',
      )}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label={`Drag to reorder ${question.title}`}
          className="rounded-md p-1 text-zinc-500 hover:bg-zinc-800 hover:text-indigo-300 cursor-grab active:cursor-grabbing touch-none"
        >
          <GripVertical className="h-4 w-4" />
        </button>
        <Checkbox
          checked
          onCheckedChange={onToggleInclude}
          ariaLabel={`Include ${question.title} in mock interview`}
        />
        <span className="w-5 text-xs font-mono text-zinc-500">{index + 1}.</span>
        {question.hasVideo ? (
          <Video className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
        ) : (
          <Mic className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
        )}
        <span className="truncate text-sm text-zinc-200">{question.title}</span>
      </div>

      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="icon"
          disabled={index === 0}
          onClick={() => onMove(-1)}
          aria-label={`Move ${question.title} up`}
        >
          <ArrowUp className="h-3.5 w-3.5" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          disabled={index === total - 1}
          onClick={() => onMove(1)}
          aria-label={`Move ${question.title} down`}
        >
          <ArrowDown className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

export function MockInterviewPanel({
  questions,
  orderedQuestionIds,
  onChangeQuestionOrder,
  mockInterviews,
  selectedMockInterviewId,
  checkedMockInterviewIds,
  onStartMockInterview,
  onSelectMockInterview,
  onRenameMockInterview,
  onSaveMockInterviewNotes,
  onSaveMockInterviewTranscript,
  onToggleStar,
  onToggleCheck,
  onSelectAllUnstarred,
  onClearSelection,
  onDeleteSelected,
}: MockInterviewPanelProps) {
  const [activeDragId, setActiveDragId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 5 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const questionMap = useMemo(() => new Map(questions.map((q) => [q.id, q])), [questions]);

  const selectedIds = useMemo(() => {
    if (orderedQuestionIds.length === 0) {
      return questions.map((q) => q.id);
    }
    return orderedQuestionIds.filter((id) => questionMap.has(id));
  }, [orderedQuestionIds, questions, questionMap]);

  const orderedSelectedQuestions = useMemo(
    () => selectedIds.map((id) => questionMap.get(id)!).filter(Boolean),
    [selectedIds, questionMap],
  );

  const unselectedQuestions = useMemo(
    () => questions.filter((q) => !selectedIds.includes(q.id)),
    [questions, selectedIds],
  );

  const moveQuestion = (index: number, delta: -1 | 1) => {
    const targetIndex = index + delta;
    if (targetIndex < 0 || targetIndex >= selectedIds.length) return;
    onChangeQuestionOrder(arrayMove(selectedIds, index, targetIndex));
  };

  const toggleInclude = (id: string, include: boolean) => {
    if (include) {
      onChangeQuestionOrder([...selectedIds, id]);
    } else {
      onChangeQuestionOrder(selectedIds.filter((item) => item !== id));
    }
  };

  const handleDragStart = (event: DragStartEvent) => {
    setActiveDragId(String(event.active.id));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveDragId(null);
    if (!over || active.id === over.id) return;

    const oldIndex = selectedIds.indexOf(String(active.id));
    const newIndex = selectedIds.indexOf(String(over.id));
    if (oldIndex !== -1 && newIndex !== -1) {
      onChangeQuestionOrder(arrayMove(selectedIds, oldIndex, newIndex));
    }
  };

  const activeDragQuestion = activeDragId ? questionMap.get(activeDragId) ?? null : null;
  const activeDragIndex = activeDragId ? selectedIds.indexOf(activeDragId) : -1;

  const selectedInterview =
    mockInterviews.find((m) => m.id === selectedMockInterviewId) ?? mockInterviews[0] ?? null;

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 p-4 sm:p-6">
      {/* Interview Question Queue & Drag-and-Drop Ordering */}
      <section className="rounded-2xl border border-zinc-800/90 bg-zinc-900/40 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-zinc-100">Mock Interview</h2>
            <p className="mt-1 text-xs text-zinc-400">
              Drag the handle to reorder your questions, then record a continuous interview while
              playing prompts on demand.
            </p>
          </div>

          <Button
            variant="primary"
            size="md"
            disabled={orderedSelectedQuestions.length === 0}
            onClick={onStartMockInterview}
          >
            <Video className="h-4 w-4" />
            <span>Start Mock Interview</span>
          </Button>
        </div>

        <div className="mt-4 space-y-2">
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
            onDragCancel={() => setActiveDragId(null)}
          >
            <SortableContext items={selectedIds} strategy={verticalListSortingStrategy}>
              {orderedSelectedQuestions.map((q, idx) => (
                <SortableQuestionRow
                  key={q.id}
                  question={q}
                  index={idx}
                  total={orderedSelectedQuestions.length}
                  onToggleInclude={(checked) => toggleInclude(q.id, checked)}
                  onMove={(delta) => moveQuestion(idx, delta)}
                />
              ))}
            </SortableContext>

            <DragOverlay>
              {activeDragQuestion ? (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-indigo-500/80 bg-zinc-900/95 px-3 py-2.5 shadow-2xl shadow-indigo-950/70 ring-2 ring-indigo-500/40 scale-[1.01] backdrop-blur">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <GripVertical className="h-4 w-4 shrink-0 text-indigo-400" />
                    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-indigo-500/20 px-1.5 text-xs font-mono font-semibold text-indigo-300">
                      {activeDragIndex + 1}
                    </span>
                    {activeDragQuestion.hasVideo ? (
                      <Video className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
                    ) : (
                      <Mic className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
                    )}
                    <span className="truncate text-sm font-medium text-zinc-100">
                      {activeDragQuestion.title}
                    </span>
                  </div>
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>

          {unselectedQuestions.map((q) => (
            <div
              key={q.id}
              className="flex items-center gap-2.5 rounded-xl border border-dashed border-zinc-800/60 bg-zinc-950/30 px-3 py-2 opacity-65"
            >
              <Checkbox
                checked={false}
                onCheckedChange={(checked) => toggleInclude(q.id, checked)}
                ariaLabel={`Include ${q.title} in mock interview`}
              />
              <span className="truncate text-sm text-zinc-400">{q.title}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Split View: Mock Interviews List + Playback/Notes/Transcript */}
      <section className="grid flex-1 grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <ResponseList
            responses={mockInterviews}
            selectedResponseId={selectedInterview?.id ?? null}
            checkedResponseIds={checkedMockInterviewIds}
            heading="Mock Interviews"
            untitledLabel="Untitled Mock Interview"
            emptyTitle="No mock interviews recorded yet"
            emptySubtitle='Order your questions above and click "Start Mock Interview".'
            onSelectResponse={onSelectMockInterview}
            onRenameResponse={onRenameMockInterview}
            onToggleStar={onToggleStar}
            onToggleCheck={onToggleCheck}
            onSelectAllUnstarred={onSelectAllUnstarred}
            onClearSelection={onClearSelection}
            onDeleteSelected={onDeleteSelected}
          />
        </div>

        <div className="lg:col-span-7">
          <PlaybackDetailsCard
            item={selectedInterview}
            defaultHeading="Mock Interview Playback"
            emptyTitle="Select a mock interview to play it back"
            emptySubtitle="Your recorded mock interview video/audio, notes, and transcript will appear here."
            subtitleTags={selectedInterview?.questionTitles}
            onToggleStar={onToggleStar}
            onSaveNotes={onSaveMockInterviewNotes}
            onSaveTranscript={onSaveMockInterviewTranscript}
          />
        </div>
      </section>
    </div>
  );
}
