import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ResponseList } from '../components/ResponseList';
import type { InterviewResponse } from '../types';

const sampleResponses: InterviewResponse[] = [
  {
    id: 'r-newest',
    questionId: 'q-1',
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
    hasVideo: false,
    mediaBlob: new Blob(['a'], { type: 'audio/webm' }),
    mimeType: 'audio/webm',
    durationMs: 8000,
    starred: false,
    createdAt: 1735400000000,
  },
];

describe('ResponseList', () => {
  it('renders responses and triggers star, select unstarred, and delete actions', () => {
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

    fireEvent.click(screen.getByText('Select Unstarred'));
    expect(onSelectAllUnstarred).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Delete selected responses' }));
    expect(onDeleteSelected).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Star response' }));
    expect(onToggleStar).toHaveBeenCalledWith('r-older');
  });
});
