import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ResponseList } from '../components/ResponseList';
import type { InterviewResponse } from '../types';

const sampleResponses: InterviewResponse[] = [
  {
    id: 'r-newest',
    questionId: 'q-1',
    label: 'Zebra Take',
    hasVideo: true,
    mediaBlob: new Blob(['v'], { type: 'video/webm' }),
    mimeType: 'video/webm',
    durationMs: 15000,
    starred: true,
    createdAt: 1735500000000,
  },
  {
    id: 'r-older',
    questionId: 'q-1',
    label: 'Alpha Take',
    hasVideo: false,
    mediaBlob: new Blob(['a'], { type: 'audio/webm' }),
    mimeType: 'audio/webm',
    durationMs: 8000,
    starred: false,
    createdAt: 1735400000000,
  },
];

describe('ResponseList', () => {
  it('renders labeled responses and triggers star, select unstarred, and delete actions', () => {
    const onSelectResponse = vi.fn();
    const onToggleStar = vi.fn();
    const onToggleCheck = vi.fn();
    const onSelectAllUnstarred = vi.fn();
    const onClearSelection = vi.fn();
    const onDeleteSelected = vi.fn();

    render(
      <ResponseList
        responses={sampleResponses}
        selectedResponseId="r-newest"
        checkedResponseIds={['r-older']}
        onSelectResponse={onSelectResponse}
        onToggleStar={onToggleStar}
        onToggleCheck={onToggleCheck}
        onSelectAllUnstarred={onSelectAllUnstarred}
        onClearSelection={onClearSelection}
        onDeleteSelected={onDeleteSelected}
      />,
    );

    expect(screen.getByText('Responses (2)')).toBeInTheDocument();
    expect(screen.getByText('Zebra Take')).toBeInTheDocument();
    expect(screen.getByText('Alpha Take')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Select Unstarred'));
    expect(onSelectAllUnstarred).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Delete selected responses' }));
    expect(onDeleteSelected).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Star response' }));
    expect(onToggleStar).toHaveBeenCalledWith('r-older');
  });

  it('supports sorting by alphabet, star, and filtering starred only', () => {
    render(
      <ResponseList
        responses={sampleResponses}
        selectedResponseId="r-newest"
        checkedResponseIds={[]}
        onSelectResponse={vi.fn()}
        onToggleStar={vi.fn()}
        onToggleCheck={vi.fn()}
        onSelectAllUnstarred={vi.fn()}
        onClearSelection={vi.fn()}
        onDeleteSelected={vi.fn()}
      />,
    );

    // Sort A–Z: Alpha Take should appear before Zebra Take
    fireEvent.click(screen.getByRole('button', { name: 'Sort alphabetically' }));
    const items = screen.getAllByText(/Take$/);
    expect(items.map((el) => el.textContent)).toEqual(['Alpha Take', 'Zebra Take']);

    // Filter Starred Only: only Zebra Take remains visible
    fireEvent.click(screen.getByRole('button', { name: /Starred Only/i }));
    expect(screen.getByText('Responses (1 of 2)')).toBeInTheDocument();
    expect(screen.getByText('Zebra Take')).toBeInTheDocument();
    expect(screen.queryByText('Alpha Take')).not.toBeInTheDocument();
  });

  it('allows inline editing of a response label', async () => {
    const onRenameResponse = vi.fn().mockResolvedValue(undefined);

    render(
      <ResponseList
        responses={[sampleResponses[1]]}
        selectedResponseId="r-older"
        checkedResponseIds={[]}
        onSelectResponse={vi.fn()}
        onRenameResponse={onRenameResponse}
        onToggleStar={vi.fn()}
        onToggleCheck={vi.fn()}
        onSelectAllUnstarred={vi.fn()}
        onClearSelection={vi.fn()}
        onDeleteSelected={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Edit response label' }));
    const input = screen.getByDisplayValue('Alpha Take');
    fireEvent.change(input, { target: { value: 'Strong STAR Answer' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save response label' }));

    await waitFor(() => {
      expect(onRenameResponse).toHaveBeenCalledWith('r-older', 'Strong STAR Answer');
    });
  });
});
