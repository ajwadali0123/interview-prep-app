import {
  AudioWaveform,
  Camera,
  Download,
  DownloadCloud,
  FolderOpen,
  Mic,
  MonitorSpeaker,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { db } from '../db/database';
import { useMediaDevices } from '../hooks/useMediaDevices';
import { loadDefaultRecordings } from '../lib/defaultRecordings';
import {
  copyDefaultRecordingsToDirectory,
  exportAllLibraryToTarget,
  isLocalDirectorySupported,
  loadDirectoryLibrary,
  pickLocalDirectory,
  type DirectoryTarget,
} from '../lib/directoryStorage';
import {
  serializeFullLibraryBackup,
  triggerBundleDownload,
} from '../lib/questionArchive';
import { useAppStore } from '../store/useAppStore';
import { Button } from './ui/Button';
import { Dialog, DialogContent } from './ui/Dialog';
import { Select } from './ui/Select';
import { Switch } from './ui/Switch';

export function SettingsModal() {
  const isOpen = useAppStore((s) => s.isSettingsOpen);
  const setOpen = useAppStore((s) => s.setSettingsOpen);
  const audioInputId = useAppStore((s) => s.audioInputId);
  const videoInputId = useAppStore((s) => s.videoInputId);
  const noiseSuppressionEnabled = useAppStore((s) => s.noiseSuppressionEnabled);
  const recordSystemAudio = useAppStore((s) => s.recordSystemAudio);
  const storageDirectoryPath = useAppStore((s) => s.storageDirectoryPath);
  const webDirectoryHandle = useAppStore((s) => s.webDirectoryHandle);
  const setAudioInputId = useAppStore((s) => s.setAudioInputId);
  const setVideoInputId = useAppStore((s) => s.setVideoInputId);
  const setNoiseSuppressionEnabled = useAppStore((s) => s.setNoiseSuppressionEnabled);
  const setRecordSystemAudio = useAppStore((s) => s.setRecordSystemAudio);
  const setStorageDirectoryPath = useAppStore((s) => s.setStorageDirectoryPath);
  const setWebDirectoryHandle = useAppStore((s) => s.setWebDirectoryHandle);
  const setActiveQuestionId = useAppStore((s) => s.setActiveQuestionId);

  const [pendingDirectory, setPendingDirectory] = useState<DirectoryTarget | null>(null);
  const [isCopyingDefaults, setIsCopyingDefaults] = useState(false);
  const [showUninstallConfirm, setShowUninstallConfirm] = useState(false);
  const [isUninstalling, setIsUninstalling] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [updateMessage, setUpdateMessage] = useState<string | null>(null);
  const [isExportingAll, setIsExportingAll] = useState(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  const directorySupported = isLocalDirectorySupported();
  const activeDirectoryLabel = storageDirectoryPath || webDirectoryHandle?.name || null;

  const applyDirectoryTarget = (picked: DirectoryTarget) => {
    if (picked.kind === 'electron') {
      setWebDirectoryHandle(null);
      setStorageDirectoryPath(picked.path);
    } else {
      setStorageDirectoryPath(null);
      setWebDirectoryHandle(picked.handle);
    }
  };

  const handleChooseDirectory = async () => {
    try {
      const picked = await pickLocalDirectory();
      if (!picked) return;
      setPendingDirectory(picked);
    } catch {
      // User cancelled picker
    }
  };

  const handleConfirmDirectoryChoice = async (copyDefaults: boolean) => {
    if (!pendingDirectory) return;
    if (copyDefaults) {
      setIsCopyingDefaults(true);
      try {
        const defaults = await loadDefaultRecordings();
        if (defaults.questions.length > 0) {
          await copyDefaultRecordingsToDirectory(pendingDirectory, defaults);
        }
      } finally {
        setIsCopyingDefaults(false);
      }
    }
    applyDirectoryTarget(pendingDirectory);
    setPendingDirectory(null);
  };

  const handleResetDirectory = () => {
    setStorageDirectoryPath(null);
    setWebDirectoryHandle(null);
  };

  const handleExportAll = async () => {
    setExportMessage(null);
    setIsExportingAll(true);
    try {
      const electronSourceDir =
        typeof window !== 'undefined' && window.electronFS && storageDirectoryPath
          ? storageDirectoryPath
          : undefined;

      let questions;
      let responses;
      let mockInterviews;
      if (electronSourceDir) {
        const loaded = await loadDirectoryLibrary({ kind: 'electron', path: electronSourceDir });
        questions = loaded.questions;
        responses = loaded.responses;
        mockInterviews = loaded.mockInterviews;
      } else if (webDirectoryHandle) {
        const loaded = await loadDirectoryLibrary({ kind: 'web', handle: webDirectoryHandle });
        questions = loaded.questions;
        responses = loaded.responses;
        mockInterviews = loaded.mockInterviews;
      } else {
        questions = await db.questions.orderBy('createdAt').toArray();
        responses = await db.responses.toArray();
        mockInterviews = await db.mockInterviews.toArray();
      }

      if (directorySupported) {
        const destTarget = await pickLocalDirectory();
        if (!destTarget) {
          return;
        }
        const counts = await exportAllLibraryToTarget(destTarget, {
          electronSourceDir,
          questions,
          responses,
          mockInterviews,
        });
        const destName = destTarget.kind === 'electron' ? destTarget.path : destTarget.handle.name;
        setExportMessage(
          `Exported ${counts.questionCount} questions, ${counts.responseCount} responses, and ${counts.mockInterviewCount} mock interviews to ${destName}.`,
        );
        return;
      }

      const backup = await serializeFullLibraryBackup(questions, responses, mockInterviews);
      const stamp = new Date().toISOString().slice(0, 10);
      triggerBundleDownload(`interview-prep-export-${stamp}.json`, backup);
      setExportMessage(
        `Downloaded backup with ${questions.length} questions, ${responses.length} responses, and ${mockInterviews.length} mock interviews.`,
      );
    } catch (err) {
      setExportMessage(err instanceof Error ? err.message : 'Failed to export library.');
    } finally {
      setIsExportingAll(false);
    }
  };

  const handleConfirmUninstall = async () => {
    setIsUninstalling(true);
    try {
      await db.transaction('rw', db.questions, db.responses, db.mockInterviews, async () => {
        await db.responses.clear();
        await db.questions.clear();
        await db.mockInterviews.clear();
      });
      localStorage.clear();
      setStorageDirectoryPath(null);
      setWebDirectoryHandle(null);
      setActiveQuestionId(null);

      if (window.electronEnv?.uninstallApp) {
        await window.electronEnv.uninstallApp();
        return;
      }

      setShowUninstallConfirm(false);
      setOpen(false);
    } finally {
      setIsUninstalling(false);
    }
  };

  const handleUpdateApp = async () => {
    if (!window.electronEnv?.checkForUpdate || !window.electronEnv?.installUpdate) {
      setUpdateMessage('App auto-update is only available in the desktop executable.');
      return;
    }

    setIsUpdating(true);
    setUpdateMessage('Checking GitHub for latest release...');
    try {
      const info = await window.electronEnv.checkForUpdate();
      if (!info.updateAvailable) {
        setUpdateMessage(`You are already on the latest version (v${info.currentVersion}).`);
        return;
      }

      setUpdateMessage(`Downloading v${info.latestVersion}...`);
      const res = await window.electronEnv.installUpdate(
        info.assetUrl,
        info.assetName,
        info.releaseUrl,
      );
      if (res.started) {
        setUpdateMessage(`Updating to v${info.latestVersion} and restarting...`);
      } else if (res.reason) {
        setUpdateMessage(res.reason);
      }
    } catch (err) {
      setUpdateMessage(err instanceof Error ? err.message : 'Failed to check for updates.');
    } finally {
      setIsUpdating(false);
    }
  };

  const { audioDevices, videoDevices, isLoading, error, refreshDevices } = useMediaDevices();

  useEffect(() => {
    if (isOpen) {
      void refreshDevices(true);
    }
  }, [isOpen, refreshDevices]);

  const audioOptions = [
    { value: 'default', label: 'System Default Microphone' },
    ...audioDevices
      .filter((d) => d.deviceId !== 'default')
      .map((d) => ({ value: d.deviceId, label: d.label })),
  ];

  const videoOptions = [
    { value: 'default', label: 'System Default Camera' },
    ...videoDevices
      .filter((d) => d.deviceId !== 'default')
      .map((d) => ({ value: d.deviceId, label: d.label })),
  ];

  return (
    <>
      <Dialog open={isOpen} onOpenChange={setOpen}>
      <DialogContent
        title="Audio & Video Settings"
        description="Choose which microphone and camera are used when recording questions and responses."
      >
        <div className="space-y-5">
          {error && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          <div className="space-y-2">
            <label className="flex items-center gap-2 text-sm font-medium text-zinc-200">
              <Mic className="h-4 w-4 text-indigo-400" />
              Audio Input (Microphone)
            </label>
            <Select
              ariaLabel="Audio Input Device"
              value={audioOptions.some((o) => o.value === audioInputId) ? audioInputId : 'default'}
              onValueChange={setAudioInputId}
              options={audioOptions}
            />
            <p className="text-xs text-zinc-500">
              {audioDevices.length} microphone{audioDevices.length === 1 ? '' : 's'} detected
            </p>
          </div>

          <div className="space-y-2">
            <label className="flex items-center gap-2 text-sm font-medium text-zinc-200">
              <Camera className="h-4 w-4 text-indigo-400" />
              Video Input (Camera)
            </label>
            <Select
              ariaLabel="Video Input Device"
              value={videoOptions.some((o) => o.value === videoInputId) ? videoInputId : 'default'}
              onValueChange={setVideoInputId}
              options={videoOptions}
            />
            <p className="text-xs text-zinc-500">
              {videoDevices.length} camera{videoDevices.length === 1 ? '' : 's'} detected
            </p>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950/60 px-3.5 py-3">
            <div className="flex items-start gap-2.5 pr-4">
              <AudioWaveform className="mt-0.5 h-4 w-4 shrink-0 text-indigo-400" />
              <div>
                <label
                  htmlFor="noise-suppression-switch"
                  className="text-sm font-medium text-zinc-200 cursor-pointer"
                >
                  Background Noise Suppression
                </label>
                <p className="text-xs text-zinc-500">
                  Reduces fans, keyboards, and ambient noise using RNNoise AI filtering.
                </p>
              </div>
            </div>
            <Switch
              id="noise-suppression-switch"
              checked={noiseSuppressionEnabled}
              onCheckedChange={setNoiseSuppressionEnabled}
            />
          </div>

          <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950/60 px-3.5 py-3">
            <div className="flex items-start gap-2.5 pr-4">
              <MonitorSpeaker className="mt-0.5 h-4 w-4 shrink-0 text-indigo-400" />
              <div>
                <label
                  htmlFor="system-audio-switch"
                  className="text-sm font-medium text-zinc-200 cursor-pointer"
                >
                  Record Computer Audio
                </label>
                <p className="text-xs text-zinc-500">
                  Mix system/call audio (e.g., Zoom, Meet, Discord) with your microphone.
                </p>
              </div>
            </div>
            <Switch
              id="system-audio-switch"
              checked={recordSystemAudio}
              onCheckedChange={setRecordSystemAudio}
            />
          </div>

          <div className="space-y-2.5 rounded-xl border border-zinc-800 bg-zinc-950/60 px-3.5 py-3">
            <div className="flex items-start gap-2.5">
              <FolderOpen className="mt-0.5 h-4 w-4 shrink-0 text-indigo-400" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-zinc-200">Recordings Directory</p>
                <p className="text-xs text-zinc-500">
                  Choose a local folder where questions and responses are pulled from and saved to.
                </p>
                <p
                  className="mt-1.5 truncate rounded-md border border-zinc-800 bg-zinc-900/80 px-2.5 py-1.5 font-mono text-xs text-zinc-300"
                  title={activeDirectoryLabel ?? 'App Default (IndexedDB)'}
                >
                  {activeDirectoryLabel ?? 'App Default (IndexedDB)'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pl-6">
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleChooseDirectory()}
                disabled={!directorySupported}
              >
                <FolderOpen className="h-3.5 w-3.5" />
                Choose Folder
              </Button>
              {activeDirectoryLabel && (
                <Button variant="ghost" size="sm" onClick={handleResetDirectory}>
                  <RotateCcw className="h-3.5 w-3.5" />
                  Use Default
                </Button>
              )}
            {!directorySupported && (
                <span className="text-[11px] text-zinc-500">
                  Requires Electron desktop app or Chromium File System Access API.
                </span>
              )}
            </div>
          </div>

          <div className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-950/60 px-3.5 py-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <Download className="mt-0.5 h-4 w-4 shrink-0 text-indigo-400" />
                <div>
                  <p className="text-sm font-medium text-zinc-200">Export All Data</p>
                  <p className="text-xs text-zinc-500">
                    Export all questions, responses, mock interviews, notes, and transcripts.
                  </p>
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                disabled={isExportingAll}
                onClick={() => void handleExportAll()}
              >
                <Download className="h-3.5 w-3.5" />
                <span>{isExportingAll ? 'Exporting...' : 'Export All'}</span>
              </Button>
            </div>
            {exportMessage && (
              <p className="pl-6 text-xs text-indigo-300">{exportMessage}</p>
            )}
          </div>

          <div className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-950/60 px-3.5 py-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <DownloadCloud className="mt-0.5 h-4 w-4 shrink-0 text-indigo-400" />
                <div>
                  <p className="text-sm font-medium text-zinc-200">Application Update</p>
                  <p className="text-xs text-zinc-500">
                    Check GitHub Releases and replace this executable with the latest version.
                  </p>
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                disabled={isUpdating}
                onClick={() => void handleUpdateApp()}
              >
                <DownloadCloud className="h-3.5 w-3.5" />
                <span>{isUpdating ? 'Updating...' : 'Update App'}</span>
              </Button>
            </div>
            {updateMessage && (
              <p className="pl-6 text-xs text-indigo-300">{updateMessage}</p>
            )}
          </div>

          <div className="flex items-center justify-between border-t border-zinc-800 pt-4">
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => void refreshDevices(true)}
                disabled={isLoading}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                Refresh Devices
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowUninstallConfirm(true)}
                className="text-rose-400 hover:bg-rose-500/10 hover:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Uninstall
              </Button>
            </div>

            <Button variant="primary" size="sm" onClick={() => setOpen(false)}>
              Done
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>

    <Dialog
      open={pendingDirectory !== null}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !isCopyingDefaults) setPendingDirectory(null);
      }}
    >
      <DialogContent
        title="Copy Default Recordings?"
        description="Would you like to save the default interview questions and recordings to this directory as well?"
        className="max-w-md"
      >
        <div className="space-y-4">
          <p className="truncate rounded-md border border-zinc-800 bg-zinc-950/70 px-2.5 py-1.5 font-mono text-xs text-zinc-300">
            {pendingDirectory?.kind === 'electron'
              ? pendingDirectory.path
              : pendingDirectory?.handle.name}
          </p>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={isCopyingDefaults}
              onClick={() => void handleConfirmDirectoryChoice(false)}
            >
              No, Just Switch
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={isCopyingDefaults}
              onClick={() => void handleConfirmDirectoryChoice(true)}
            >
              {isCopyingDefaults ? 'Copying...' : 'Yes, Save Defaults'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>

    <Dialog
      open={showUninstallConfirm}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !isUninstalling) setShowUninstallConfirm(false);
      }}
    >
      <DialogContent
        title="Uninstall InterviewPrep Studio?"
        description="This will permanently delete all recordings in app storage, clear your settings, and remove the application executable."
        className="max-w-md"
      >
        <div className="space-y-4">
          {activeDirectoryLabel && (
            <p className="rounded-lg border border-zinc-800 bg-zinc-950/70 px-3 py-2 text-xs text-zinc-400">
              Note: Recordings saved in your custom folder ({activeDirectoryLabel}) will not be
              deleted.
            </p>
          )}
          <div className="flex items-center justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={isUninstalling}
              onClick={() => setShowUninstallConfirm(false)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              disabled={isUninstalling}
              onClick={() => void handleConfirmUninstall()}
            >
              <Trash2 className="h-3.5 w-3.5" />
              {isUninstalling ? 'Uninstalling...' : 'Confirm Uninstall'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  </>
  );
}
