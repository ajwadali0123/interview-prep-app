import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsModal } from '../components/SettingsModal';
import { useAppStore } from '../store/useAppStore';

describe('SettingsModal', () => {
  beforeEach(() => {
    useAppStore.setState({
      isSettingsOpen: true,
      audioInputId: 'default',
      videoInputId: 'default',
    });

    const stop = vi.fn();
    const mockDevices = [
      { deviceId: 'mic-1', kind: 'audioinput', label: 'Blue Yeti Mic' },
      { deviceId: 'cam-1', kind: 'videoinput', label: 'Logitech C920' },
    ];

    vi.stubGlobal('navigator', {
      mediaDevices: {
        enumerateDevices: vi.fn().mockResolvedValue(mockDevices),
        getUserMedia: vi.fn().mockResolvedValue({
          getTracks: () => [{ stop }],
        }),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('lists detected audio and video devices and toggles background noise suppression', async () => {
    render(<SettingsModal />);

    expect(screen.getByText('Audio & Video Settings')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('1 microphone detected')).toBeInTheDocument();
      expect(screen.getByText('1 camera detected')).toBeInTheDocument();
    });

    const toggle = screen.getByRole('switch', { name: /Background Noise Suppression/i });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(toggle);
    expect(useAppStore.getState().noiseSuppressionEnabled).toBe(true);
  });
});
