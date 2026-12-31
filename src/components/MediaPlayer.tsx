import 'media-chrome';
import { Mic, Video } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { cn, formatDuration } from '../lib/utils';

interface MediaPlayerProps {
  blob?: Blob;
  src?: string;
  hasVideo: boolean;
  durationMs?: number;
  title?: string;
  compact?: boolean;
  expanded?: boolean;
  className?: string;
}

/**
 * Chromium's MediaRecorder produces WebM blobs without Duration headers,
 * causing HTMLMediaElement.duration to be Infinity until sought to the end.
 * Seeking to a large timestamp forces Chromium to compute the real duration
 * so media-chrome displays the end time and enables accurate scrubbing.
 */
function fixWebmInfinityDuration(mediaEl: HTMLMediaElement): void {
  if (Number.isFinite(mediaEl.duration) && mediaEl.duration > 0) {
    return;
  }

  const handleSeeked = () => {
    mediaEl.currentTime = 0;
  };

  mediaEl.addEventListener('timeupdate', handleSeeked, { once: true });
  mediaEl.currentTime = 1e10;
}

export function MediaPlayer({
  blob,
  src,
  hasVideo,
  durationMs,
  title,
  compact = false,
  expanded = false,
  className,
}: MediaPlayerProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(src ?? null);

  useEffect(() => {
    if (src) {
      setObjectUrl(src);
      return;
    }
    if (!blob) {
      setObjectUrl(null);
      return;
    }
    const url = URL.createObjectURL(blob);
    setObjectUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [blob, src]);

  const handleLoadedMetadata = useCallback((e: React.SyntheticEvent<HTMLMediaElement>) => {
    fixWebmInfinityDuration(e.currentTarget);
  }, []);

  if (!objectUrl) return null;

  if (hasVideo) {
    return (
      <div
        className={cn(
          'overflow-hidden rounded-xl border border-zinc-800 bg-black shadow-lg',
          className,
        )}
      >
        <media-controller className="block w-full">
          <video
            slot="media"
            src={objectUrl}
            playsInline
            preload="metadata"
            onLoadedMetadata={handleLoadedMetadata}
            className={cn(
              'w-full bg-black object-contain',
              compact ? 'max-h-56' : expanded ? 'max-h-[60vh] aspect-video' : 'max-h-[420px] aspect-video',
            )}
          />
          <media-control-bar className="w-full px-2 py-1">
            <media-play-button className="px-2" />
            <media-time-display showduration className="px-2 text-xs" />
            <media-time-range className="flex-1" />
            <media-playback-rate-button className="px-2 text-xs" />
            <media-mute-button className="px-2" />
            <media-volume-range className="w-20" />
            <media-fullscreen-button className="px-2" />
          </media-control-bar>
        </media-controller>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950/90 p-3 shadow-inner',
        className,
      )}
    >
      <div className="mb-2.5 flex items-center justify-between gap-3 px-1">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-400">
            <Mic className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-zinc-200">
              {title || 'Audio Recording'}
            </p>
            <p className="text-xs text-zinc-500 flex items-center gap-1">
              <span>Audio only</span>
              {durationMs !== undefined && (
                <>
                  <span>•</span>
                  <span>{formatDuration(durationMs)}</span>
                </>
              )}
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-[11px] text-zinc-400">
          <Video className="h-3 w-3 opacity-40" />
          Audio
        </span>
      </div>

      <media-controller audio className="block w-full rounded-lg overflow-hidden">
        <audio
          slot="media"
          src={objectUrl}
          preload="metadata"
          onLoadedMetadata={handleLoadedMetadata}
        />
        <media-control-bar className="w-full rounded-lg bg-zinc-900/90 px-2 py-1">
          <media-play-button className="px-2" />
          <media-time-display showduration className="px-2 text-xs" />
          <media-time-range className="flex-1" />
          <media-playback-rate-button className="px-2 text-xs" />
          <media-mute-button className="px-2" />
          <media-volume-range className="w-16" />
        </media-control-bar>
      </media-controller>
    </div>
  );
}
