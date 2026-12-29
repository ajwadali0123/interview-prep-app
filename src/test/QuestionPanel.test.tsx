import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { QuestionPanel } from '../components/QuestionPanel';
import type { InterviewResponse, Question } from '../types';

const sampleQuestion: Question = {
  id: 'q-1',
  title: 'Tell me about yourself',
  hasVideo: false,
  mediaBlob: new Blob(['q'], { type: 'audio/webm' }),
  mimeType: 'audio/webm',
  durationMs: 5000,
  createdAt: 1735500000000,
};

const sampleResponse: InterviewResponse = {
  id: 'r-1',
  questionId: 'q-1',
  hasVideo: true,
  mediaBlob: new Blob(['r'], { type: 'video/webm' }),
  mimeType: 'video/webm',
  durationMs: 12000,
  starred: false,
  createdAt: 1735501000000,
};

describe('QuestionPanel', () => {
  it('allows renaming the question title, creating a response, and deleting the question', async () => {
    const onRenameQuestion = vi.fn().mockResolvedValue(undefined);
    const onDeleteQuestion = vi.fn().mockResolvedValue(undefined);
    const onCreateResponse = vi.fn();

    render(
      <QuestionPanel
        question={sampleQuestion}
        responses={[]}
        selectedResponseId={null}
        checkedResponseIds={[]}
        onRenameQuestion={onRenameQuestion}
        onDeleteQuestion={onDeleteQuestion}
        onCreateResponse={onCreateResponse}
        onSelectResponse={vi.fn()}
        onToggleStar={vi.fn()}
        onToggleCheck={vi.fn()}
        onSelectAllUnstarred={vi.fn()}
        onClearSelection={vi.fn()}
        onDeleteSelected={vi.fn()}
      />,
    );

    // Empty response playback state
    expect(screen.getByText('Select a response to play it back')).toBeInTheDocument();

    // Rename title
    fireEvent.click(screen.getByRole('button', { name: 'Edit question title' }));
    const input = screen.getByDisplayValue('Tell me about yourself');
    fireEvent.change(input, { target: { value: 'Elevator Pitch' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(onRenameQuestion).toHaveBeenCalledWith('Elevator Pitch');
    });

    // Create response button
    fireEvent.click(screen.getByRole('button', { name: /Create Response/i }));
    expect(onCreateResponse).toHaveBeenCalledTimes(1);

    // Delete question button
    fireEvent.click(screen.getByRole('button', { name: 'Delete question' }));
    expect(onDeleteQuestion).toHaveBeenCalledTimes(1);
  });

  it('displays response playback header and star toggle when a response is selected', () => {
    const onToggleStar = vi.fn();

    render(
      <QuestionPanel
        question={sampleQuestion}
        responses={[sampleResponse]}
        selectedResponseId="r-1"
        checkedResponseIds={[]}
        onRenameQuestion={vi.fn()}
        onDeleteQuestion={vi.fn()}
        onCreateResponse={vi.fn()}
        onSelectResponse={vi.fn()}
        onToggleStar={onToggleStar}
        onToggleCheck={vi.fn()}
        onSelectAllUnstarred={vi.fn()}
        onClearSelection={vi.fn()}
        onDeleteSelected={vi.fn()}
      />,
    );

    expect(screen.getByText('Response Playback')).toBeInTheDocument();
    const starBtn = screen.getByRole('button', { name: 'Star' });
    fireEvent.click(starBtn);
    expect(onToggleStar).toHaveBeenCalledWith('r-1');
  });
});
