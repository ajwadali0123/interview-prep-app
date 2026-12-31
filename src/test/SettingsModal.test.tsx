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
    delete window.electronFS;
    delete window.electronEnv;
  });

  it('lists detected audio and video devices, toggles noise suppression, and picks a folder', async () => {
    window.electronFS = {
      pickDirectory: vi.fn().mockResolvedValue('/home/user/InterviewRecordings'),
      loadLibrary: vi.fn(),
      loadDefaultLibrary: vi.fn(),
      saveLibraryIndex: vi.fn(),
      saveMediaFile: vi.fn(),
      deleteMediaFiles: vi.fn(),
    };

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

    const sysAudioToggle = screen.getByRole('switch', { name: /Record Computer Audio/i });
    expect(sysAudioToggle).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(sysAudioToggle);
    expect(useAppStore.getState().recordSystemAudio).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /Choose Folder/i }));
    expect(await screen.findByText('Copy Default Recordings?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /No, Just Switch/i }));

    await waitFor(() => {
      expect(useAppStore.getState().storageDirectoryPath).toBe('/home/user/InterviewRecordings');
    });
  });

  it('prompts for confirmation and invokes uninstallApp when confirmed', async () => {
    const uninstallApp = vi.fn().mockResolvedValue({ scheduled: true, isPackaged: true });
    window.electronEnv = { platform: 'win32', uninstallApp };

    render(<SettingsModal />);

    fireEvent.click(screen.getByRole('button', { name: /Uninstall/i }));
    expect(screen.getByText('Uninstall InterviewPrep Studio?')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Confirm Uninstall/i }));
    await waitFor(() => {
      expect(uninstallApp).toHaveBeenCalledTimes(1);
    });
  });

  it('checks for updates and installs when a newer GitHub release exists', async () => {
    const checkForUpdate = vi.fn().mockResolvedValue({
      updateAvailable: true,
      currentVersion: '1.2.1',
      latestVersion: '1.3.0',
      releaseUrl: 'https://github.com/ajwadali0123/interview-prep-app/releases/tag/v1.3.0',
      assetName: 'InterviewPrep Studio 1.3.0.exe',
      assetUrl: 'https://example.com/InterviewPrep.exe',
    });
    const installUpdate = vi.fn().mockResolvedValue({ started: true });
    window.electronEnv = { platform: 'win32', checkForUpdate, installUpdate };

    render(<SettingsModal />);

    fireEvent.click(screen.getByRole('button', { name: /Update App/i }));

    await waitFor(() => {
      expect(checkForUpdate).toHaveBeenCalledTimes(1);
      expect(installUpdate).toHaveBeenCalledWith(
        'https://example.com/InterviewPrep.exe',
        'InterviewPrep Studio 1.3.0.exe',
        'https://github.com/ajwadali0123/interview-prep-app/releases/tag/v1.3.0',
      );
      expect(screen.getByText(/Updating to v1.3.0 and restarting/i)).toBeInTheDocument();
    });
  });

  it('exports all questions, responses, and mock interviews from the active folder', async () => {
    useAppStore.setState({ storageDirectoryPath: '/home/user/SourceRecordings' });
    const exportDirectory = vi.fn().mockResolvedValue({ filesCopied: 3 });

    window.electronFS = {
      pickDirectory: vi.fn().mockResolvedValue('/home/user/ExportedBackup'),
      loadLibrary: vi.fn(),
      loadLibraryIndex: vi.fn().mockResolvedValue({
        questions: [
          {
            id: 'q1',
            title: 'Why Optometry',
            hasVideo: false,
            mimeType: 'audio/webm',
            durationMs: 3000,
            createdAt: 100,
            fileName: 'q_q1.webm',
          },
        ],
        responses: [
          {
            id: 'r1',
            questionId: 'q1',
            notes: 'Great pacing',
            transcript: 'My transcript',
            hasVideo: true,
            mimeType: 'video/webm',
            durationMs: 5000,
            starred: true,
            createdAt: 200,
            fileName: 'r_r1.webm',
          },
        ],
        mockInterviews: [],
      }),
      readMediaFile: vi.fn(),
      loadDefaultLibrary: vi.fn(),
      saveLibraryIndex: vi.fn(),
      saveMediaFile: vi.fn(),
      deleteMediaFiles: vi.fn(),
      exportDirectory,
    };

    render(<SettingsModal />);

    fireEvent.click(screen.getByRole('button', { name: /Export All/i }));

    await waitFor(() => {
      expect(exportDirectory).toHaveBeenCalledWith(
        '/home/user/SourceRecordings',
        '/home/user/ExportedBackup',
      );
      expect(
        screen.getByText(/Exported 1 questions, 1 responses, and 0 mock interviews/i),
      ).toBeInTheDocument();
    });
  });
});
