import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { QuestionTabs } from '../components/QuestionTabs';
import type { Question } from '../types';

const makeQuestion = (id: string, title: string, hasVideo = false): Question => ({
  id,
  title,
  hasVideo,
  mediaBlob: new Blob(['q'], { type: hasVideo ? 'video/webm' : 'audio/webm' }),
  mimeType: hasVideo ? 'video/webm' : 'audio/webm',
  durationMs: 4000,
  createdAt: Date.now(),
});

describe('QuestionTabs (dropdown selector)', () => {
  it('renders a compact dropdown for questions and triggers new question action', () => {
    const questions = [
      makeQuestion('q1', 'Behavioral Intro', false),
      makeQuestion('q2', 'System Design', true),
    ];
    const onSelectQuestion = vi.fn();
    const onNewQuestion = vi.fn();
    const onOpenMockInterview = vi.fn();

    render(
      <QuestionTabs
        questions={questions}
        activeQuestionId="q1"
        onSelectQuestion={onSelectQuestion}
        onNewQuestion={onNewQuestion}
        onOpenMockInterview={onOpenMockInterview}
      />,
    );

    expect(screen.getByText('Questions (2)')).toBeInTheDocument();
    const trigger = screen.getByRole('combobox', { name: 'Select Question' });
    expect(trigger).toHaveTextContent('Behavioral Intro');

    fireEvent.click(screen.getByRole('button', { name: /Mock Interview/i }));
    expect(onOpenMockInterview).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /New Question/i }));
    expect(onNewQuestion).toHaveBeenCalledTimes(1);

    // Open dropdown and verify New Question option is also inside the menu
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    const menuOption = screen.getByRole('option', { name: 'New Question' });
    fireEvent.click(menuOption);
    expect(onNewQuestion).toHaveBeenCalledTimes(2);
    expect(onSelectQuestion).not.toHaveBeenCalled();
  });
});
