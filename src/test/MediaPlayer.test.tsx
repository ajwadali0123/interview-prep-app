import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MediaPlayer } from '../components/MediaPlayer';

describe('MediaPlayer', () => {
  it('resolves Infinity duration on WebM recordings by seeking and resetting to 0', () => {
    const blob = new Blob(['video-bytes'], { type: 'video/webm' });
    const { container } = render(
      <MediaPlayer blob={blob} hasVideo durationMs={5000} title="Test Video" />,
    );

    const video = container.querySelector('video') as HTMLVideoElement;
    expect(video).toBeTruthy();

    Object.defineProperty(video, 'duration', {
      configurable: true,
      value: Number.POSITIVE_INFINITY,
    });

    fireEvent.loadedMetadata(video);
    expect(video.currentTime).toBe(1e10);

    fireEvent.timeUpdate(video);
    expect(video.currentTime).toBe(0);
  });
});
