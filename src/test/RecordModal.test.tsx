import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RecordModal } from '../components/RecordModal';

class MockMediaRecorder {
  state: 'inactive' | 'recording' = 'inactive';
  mimeType = 'video/webm';
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;

  static isTypeSupported = vi.fn(() => true);

  start() {
    this.state = 'recording';
  }

  stop() {
    this.state = 'inactive';
    this.ondataavailable?.({ data: new Blob(['chunk'], { type: this.mimeType }) });
    this.onstop?.();
  }
}

describe('RecordModal discard confirmation', () => {
  const stopTrack = vi.fn();

  beforeEach(() => {
    stopTrack.mockReset();
    vi.stubGlobal('MediaRecorder', MockMediaRecorder);

    const mockStream = {
      getTracks: () => [{ stop: stopTrack }],
      getVideoTracks: () => [{ kind: 'video', stop: stopTrack }],
      getAudioTracks: () => [{ kind: 'audio', stop: stopTrack }],
    } as unknown as MediaStream;

    vi.stubGlobal('navigator', {
      mediaDevices: {
        getUserMedia: vi.fn().mockResolvedValue(mockStream),
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('closes immediately when no recording has been made', async () => {
    const onOpenChange = vi.fn();
    render(
      <RecordModal
        open
        onOpenChange={onOpenChange}
        mode="response"
        questionTitle="Tell me about yourself"
        onSave={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Start Recording/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByText('Discard Recording?')).not.toBeInTheDocument();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('shows confirmation popup when closing with an active or unsaved recording', async () => {
    const onOpenChange = vi.fn();
    render(
      <RecordModal
        open
        onOpenChange={onOpenChange}
        mode="response"
        questionTitle="Tell me about yourself"
        onSave={vi.fn()}
      />,
    );

    const startBtn = await screen.findByRole('button', { name: /Start Recording/i });
    fireEvent.click(startBtn);

    expect(screen.getByRole('button', { name: /Stop Recording/i })).toBeInTheDocument();

    // Attempt to close while recording
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('Discard Recording?')).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);

    // Keep recording dismisses confirmation without closing modal
    fireEvent.click(screen.getByRole('button', { name: 'Keep Recording' }));
    expect(screen.queryByText('Discard Recording?')).not.toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);

    // Attempt to close again and confirm Discard
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('allows toggling question audio playback inside response recording modal', async () => {
    const question = {
      id: 'q-1',
      title: 'Tell me about yourself',
      hasVideo: false,
      mediaBlob: new Blob(['q-audio'], { type: 'audio/webm' }),
      mimeType: 'audio/webm',
      durationMs: 4000,
      createdAt: 1735500000000,
    };

    render(
      <RecordModal
        open
        onOpenChange={vi.fn()}
        mode="response"
        questionTitle={question.title}
        question={question}
        onSave={vi.fn()}
      />,
    );

    const playQuestionBtn = await screen.findByRole('button', { name: /Play Question/i });
    fireEvent.click(playQuestionBtn);

    expect(screen.getByRole('button', { name: /Hide Question/i })).toBeInTheDocument();
    expect(screen.getByText('Audio only')).toBeInTheDocument();
    expect(screen.getByText('0:04')).toBeInTheDocument();
  });

  it('pre-fills title and saves updated question in edit-question mode', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const question = {
      id: 'q-1',
      title: 'Original Question',
      hasVideo: false,
      mediaBlob: new Blob(['q-audio'], { type: 'audio/webm' }),
      mimeType: 'audio/webm',
      durationMs: 4000,
      createdAt: 1735500000000,
    };

    render(
      <RecordModal
        open
        onOpenChange={vi.fn()}
        mode="edit-question"
        question={question}
        onSave={onSave}
      />,
    );

    expect(screen.getByText('Re-record Question')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Original Question')).toBeInTheDocument();

    const startBtn = await screen.findByRole('button', { name: /Start Recording/i });
    fireEvent.click(startBtn);
    fireEvent.click(screen.getByRole('button', { name: /Stop Recording/i }));
    fireEvent.click(screen.getByRole('button', { name: /Update Question/i }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Original Question',
        }),
      );
    });
  });
});
