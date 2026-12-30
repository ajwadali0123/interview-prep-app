import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MockInterviewModal } from '../components/MockInterviewModal';
import { MockInterviewPanel } from '../components/MockInterviewPanel';
import type { MockInterview, Question } from '../types';

const q1: Question = {
  id: 'q1',
  title: 'Intro Question',
  hasVideo: false,
  mediaBlob: new Blob(['q1'], { type: 'audio/webm' }),
  mimeType: 'audio/webm',
  durationMs: 3000,
  createdAt: 1000,
};

const q2: Question = {
  id: 'q2',
  title: 'System Design',
  hasVideo: false,
  mediaBlob: new Blob(['q2'], { type: 'audio/webm' }),
  mimeType: 'audio/webm',
  durationMs: 5000,
  createdAt: 2000,
};

const mockInterview: MockInterview = {
  id: 'mi-1',
  label: 'Practice Loop 1',
  questionIds: ['q1', 'q2'],
  questionTitles: ['Intro Question', 'System Design'],
  notes: 'Strong pacing',
  transcript: 'Hello, my name is...',
  hasVideo: true,
  mediaBlob: new Blob(['mi'], { type: 'video/webm' }),
  mimeType: 'video/webm',
  durationMs: 25000,
  starred: false,
  createdAt: 3000,
};

describe('MockInterviewPanel', () => {
  it('allows reordering questions and displays mock interview playback, notes, and transcript', () => {
    const onChangeQuestionOrder = vi.fn();
    const onStartMockInterview = vi.fn();

    render(
      <MockInterviewPanel
        questions={[q1, q2]}
        orderedQuestionIds={['q1', 'q2']}
        onChangeQuestionOrder={onChangeQuestionOrder}
        mockInterviews={[mockInterview]}
        selectedMockInterviewId="mi-1"
        checkedMockInterviewIds={[]}
        onStartMockInterview={onStartMockInterview}
        onSelectMockInterview={vi.fn()}
        onRenameMockInterview={vi.fn()}
        onSaveMockInterviewNotes={vi.fn()}
        onSaveMockInterviewTranscript={vi.fn()}
        onToggleStar={vi.fn()}
        onToggleCheck={vi.fn()}
        onSelectAllUnstarred={vi.fn()}
        onClearSelection={vi.fn()}
        onDeleteSelected={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Move Intro Question down' }));
    expect(onChangeQuestionOrder).toHaveBeenCalledWith(['q2', 'q1']);

    fireEvent.click(screen.getByRole('button', { name: /Start Mock Interview/i }));
    expect(onStartMockInterview).toHaveBeenCalledTimes(1);

    expect(screen.getByText('Mock Interviews (1)')).toBeInTheDocument();
    expect(screen.getByText('Strong pacing')).toBeInTheDocument();
    expect(screen.getByText('Hello, my name is...')).toBeInTheDocument();
  });
});

describe('MockInterviewModal', () => {
  const playSpy = vi.fn().mockResolvedValue(undefined);
  const pauseSpy = vi.fn();

  beforeEach(() => {
    const mockStream = {
      getTracks: () => [{ stop: vi.fn() }],
      getVideoTracks: () => [{ kind: 'video', stop: vi.fn() }],
      getAudioTracks: () => [{ kind: 'audio', stop: vi.fn() }],
    } as unknown as MediaStream;

    vi.stubGlobal('navigator', {
      mediaDevices: {
        getUserMedia: vi.fn().mockResolvedValue(mockStream),
      },
    });

    vi.stubGlobal(
      'Audio',
      class MockAudio {
        src = '';
        currentTime = 0;
        onended: (() => void) | null = null;
        play = playSpy;
        pause = pauseSpy;
      },
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    playSpy.mockReset();
    pauseSpy.mockReset();
  });

  it('supports playing, replaying, advancing to next question, and jumping to specific question', async () => {
    render(
      <MockInterviewModal
        open
        onOpenChange={vi.fn()}
        orderedQuestions={[q1, q2]}
        onSave={vi.fn()}
      />,
    );

    expect(await screen.findByText('Question 1 of 2')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Play \/ Replay/i }));
    expect(playSpy).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Next Question/i }));
    expect(screen.getByText('Question 2 of 2')).toBeInTheDocument();
    expect(playSpy).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole('button', { name: /1\. Intro Question/i }));
    expect(screen.getByText('Question 1 of 2')).toBeInTheDocument();
    expect(playSpy).toHaveBeenCalledTimes(3);
  });
});
