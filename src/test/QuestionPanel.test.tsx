import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { QuestionPanel } from '../components/QuestionPanel';
import * as offlineTranscriber from '../lib/offlineTranscriber';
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

  it('displays response playback header, notes editor, transcript editor, export button, and star toggle', async () => {
    const onToggleStar = vi.fn();
    const onSaveNotes = vi.fn().mockResolvedValue(undefined);
    const onSaveTranscript = vi.fn().mockResolvedValue(undefined);
    const onExportQuestion = vi.fn();

    render(
      <QuestionPanel
        question={sampleQuestion}
        responses={[sampleResponse]}
        selectedResponseId="r-1"
        checkedResponseIds={[]}
        onRenameQuestion={vi.fn()}
        onExportQuestion={onExportQuestion}
        onDeleteQuestion={vi.fn()}
        onCreateResponse={vi.fn()}
        onSelectResponse={vi.fn()}
        onSaveNotes={onSaveNotes}
        onSaveTranscript={onSaveTranscript}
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

    fireEvent.click(screen.getByRole('button', { name: /Export/i }));
    expect(onExportQuestion).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Edit notes' }));
    const notesArea = screen.getByPlaceholderText(/Write feedback, pacing notes/i);
    fireEvent.change(notesArea, { target: { value: 'Slow down on the metrics part.' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Notes/i }));

    await waitFor(() => {
      expect(onSaveNotes).toHaveBeenCalledWith('r-1', 'Slow down on the metrics part.');
    });

    expect(screen.queryByRole('button', { name: 'Add Transcript' })).not.toBeInTheDocument();

    // Offline Whisper transcription button
    const spy = vi
      .spyOn(offlineTranscriber, 'transcribeBlobOffline')
      .mockResolvedValue('Transcribed offline via Whisper.');
    fireEvent.click(screen.getByRole('button', { name: 'Transcribe offline' }));

    await waitFor(() => {
      expect(spy).toHaveBeenCalledTimes(1);
      expect(onSaveTranscript).toHaveBeenCalledWith('r-1', 'Transcribed offline via Whisper.');
    });
    spy.mockRestore();

    // Full screen playback toggle
    fireEvent.click(screen.getByRole('button', { name: 'Full screen playback' }));
    expect(screen.getByRole('dialog', { name: 'Response Playback' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Exit full screen' }));
    expect(screen.queryByRole('dialog', { name: 'Response Playback' })).not.toBeInTheDocument();
  });

  it('prompts to save unsaved notes when closing fullscreen or switching responses without Cancel', async () => {
    const onSaveNotes = vi.fn().mockResolvedValue(undefined);
    const secondResponse: InterviewResponse = {
      ...sampleResponse,
      id: 'r-2',
      label: 'Second Take',
      createdAt: 3000,
    };

    const { rerender } = render(
      <QuestionPanel
        question={sampleQuestion}
        responses={[sampleResponse, secondResponse]}
        selectedResponseId="r-1"
        checkedResponseIds={[]}
        onRenameQuestion={vi.fn()}
        onExportQuestion={vi.fn()}
        onDeleteQuestion={vi.fn()}
        onCreateResponse={vi.fn()}
        onSelectResponse={vi.fn()}
        onSaveNotes={onSaveNotes}
        onSaveTranscript={vi.fn()}
        onToggleStar={vi.fn()}
        onToggleCheck={vi.fn()}
        onSelectAllUnstarred={vi.fn()}
        onClearSelection={vi.fn()}
        onDeleteSelected={vi.fn()}
      />,
    );

    // 1. Closing fullscreen with unsaved notes prompts to save
    fireEvent.click(screen.getByRole('button', { name: 'Full screen playback' }));
    fireEvent.click(screen.getByRole('button', { name: 'Edit notes' }));
    const fsDialog = screen.getByRole('dialog', { name: 'Response Playback' });
    const fsNotes = within(fsDialog).getByPlaceholderText(/Write feedback, pacing notes/i);
    fireEvent.change(fsNotes, { target: { value: 'Unsaved fullscreen note' } });
    fireEvent.click(screen.getByRole('button', { name: 'Exit full screen' }));

    expect(screen.getByText('Save Unsaved Notes?')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: /Save Notes/i }).at(-1)!);

    await waitFor(() => {
      expect(onSaveNotes).toHaveBeenCalledWith('r-1', 'Unsaved fullscreen note');
    });

    // 2. Switching responses with unsaved notes prompts to save for the previous response
    fireEvent.click(screen.getByRole('button', { name: 'Edit notes' }));
    fireEvent.change(screen.getByPlaceholderText(/Write feedback, pacing notes/i), {
      target: { value: 'Unsaved note before switch' },
    });

    rerender(
      <QuestionPanel
        question={sampleQuestion}
        responses={[sampleResponse, secondResponse]}
        selectedResponseId="r-2"
        checkedResponseIds={[]}
        onRenameQuestion={vi.fn()}
        onExportQuestion={vi.fn()}
        onDeleteQuestion={vi.fn()}
        onCreateResponse={vi.fn()}
        onSelectResponse={vi.fn()}
        onSaveNotes={onSaveNotes}
        onSaveTranscript={vi.fn()}
        onToggleStar={vi.fn()}
        onToggleCheck={vi.fn()}
        onSelectAllUnstarred={vi.fn()}
        onClearSelection={vi.fn()}
        onDeleteSelected={vi.fn()}
      />,
    );

    expect(screen.getByText('Save Unsaved Notes?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Save Notes/i }));

    await waitFor(() => {
      expect(onSaveNotes).toHaveBeenCalledWith('r-1', 'Unsaved note before switch');
    });

    // 3. Explicit Cancel discards without prompting
    fireEvent.click(screen.getByRole('button', { name: 'Edit notes' }));
    fireEvent.change(screen.getByPlaceholderText(/Write feedback, pacing notes/i), {
      target: { value: 'Cancelled note' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByText('Save Unsaved Notes?')).not.toBeInTheDocument();
  });
});
