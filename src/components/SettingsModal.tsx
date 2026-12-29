import { AudioWaveform, Camera, Mic, RefreshCw } from 'lucide-react';
import { useEffect } from 'react';
import { useMediaDevices } from '../hooks/useMediaDevices';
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
  const setAudioInputId = useAppStore((s) => s.setAudioInputId);
  const setVideoInputId = useAppStore((s) => s.setVideoInputId);
  const setNoiseSuppressionEnabled = useAppStore((s) => s.setNoiseSuppressionEnabled);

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

          <div className="flex items-center justify-between border-t border-zinc-800 pt-4">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void refreshDevices(true)}
              disabled={isLoading}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              Refresh Devices
            </Button>

            <Button variant="primary" size="sm" onClick={() => setOpen(false)}>
              Done
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
