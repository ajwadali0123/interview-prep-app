import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { createQuestion, createResponse, db } from '../db/database';
import { useAppStore } from '../store/useAppStore';

vi.mock('../lib/defaultRecordings', () => ({
  seedNewDefaultRecordingsToDb: vi.fn().mockResolvedValue([]),
  loadDefaultRecordings: vi.fn().mockResolvedValue({
    questions: [],
    responses: [],
    index: { questions: [], responses: [] },
  }),
}));

describe('App integration', () => {
  beforeEach(async () => {
    await db.responses.clear();
    await db.questions.clear();
    useAppStore.setState({
      audioInputId: 'default',
      videoInputId: 'default',
      defaultRecordingsSeeded: true,
      activeQuestionId: null,
      selectedResponseId: null,
      checkedResponseIds: [],
      isSettingsOpen: false,
    });
  });

  it('renders empty state when no questions exist', async () => {
    render(<App />);
    expect(await screen.findByText('Ready to practice your interviews?')).toBeInTheDocument();
  });

  it('loads questions into tabs and supports starring, selecting unstarred, and deleting', async () => {
    const q = await createQuestion({
      title: 'Why this company?',
      hasVideo: false,
      mediaBlob: new Blob(['q'], { type: 'audio/webm' }),
      mimeType: 'audio/webm',
      durationMs: 3000,
    });

    const r1 = await createResponse({
      questionId: q.id,
      hasVideo: true,
      mediaBlob: new Blob(['r1'], { type: 'video/webm' }),
      mimeType: 'video/webm',
      durationMs: 5000,
    });

    await createResponse({
      questionId: q.id,
      hasVideo: true,
      mediaBlob: new Blob(['r2'], { type: 'video/webm' }),
      mimeType: 'video/webm',
      durationMs: 7000,
    });

    // Star the first response so only the second is unstarred
    await db.responses.update(r1.id, { starred: true });

    render(<App />);

    expect(await screen.findByRole('combobox', { name: 'Select Question' })).toHaveTextContent(
      'Why this company?',
    );
    expect(await screen.findByText('Responses (2)')).toBeInTheDocument();

    // Select all unstarred -> only 1 should be selected
    fireEvent.click(screen.getByText('Select Unstarred'));
    const deleteBtn = await screen.findByRole('button', { name: 'Delete selected responses' });
    expect(deleteBtn).toHaveTextContent('Delete (1)');

    // Delete the unstarred response -> 1 starred response remains
    fireEvent.click(deleteBtn);
    await waitFor(() => {
      expect(screen.getByText('Responses (1)')).toBeInTheDocument();
    });
  });
});
