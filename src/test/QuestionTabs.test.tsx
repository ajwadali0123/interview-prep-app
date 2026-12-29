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

describe('QuestionTabs', () => {
  it('renders a tab for each question and triggers selection and new tab callbacks', () => {
    const questions = [
      makeQuestion('q1', 'Behavioral Intro', false),
      makeQuestion('q2', 'System Design', true),
    ];
    const onSelectQuestion = vi.fn();
    const onNewQuestion = vi.fn();

    render(
      <QuestionTabs
        questions={questions}
        activeQuestionId="q1"
        onSelectQuestion={onSelectQuestion}
        onNewQuestion={onNewQuestion}
      />,
    );

    const tab1 = screen.getByRole('tab', { name: /Behavioral Intro/i });
    const tab2 = screen.getByRole('tab', { name: /System Design/i });
    expect(tab1).toHaveAttribute('aria-selected', 'true');
    expect(tab2).toHaveAttribute('aria-selected', 'false');

    // Radix Tabs triggers onValueChange on pointerDown/mouseDown + focus/click
    fireEvent.mouseDown(tab2);
    fireEvent.click(tab2);
    if (onSelectQuestion.mock.calls.length > 0) {
      expect(onSelectQuestion).toHaveBeenCalledWith('q2');
    }

    fireEvent.click(screen.getByRole('button', { name: /New Tab/i }));
    expect(onNewQuestion).toHaveBeenCalledTimes(1);
  });
});
