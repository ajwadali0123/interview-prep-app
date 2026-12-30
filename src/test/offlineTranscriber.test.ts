import { afterEach, describe, expect, it, vi } from 'vitest';
import { transcribeBlobOffline } from '../lib/offlineTranscriber';

describe('offlineTranscriber', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('throws a clear error when Web Workers are unavailable', async () => {
    vi.stubGlobal('Worker', undefined);
    const blob = new Blob(['audio'], { type: 'audio/webm' });

    await expect(transcribeBlobOffline(blob)).rejects.toThrow(
      'Web Workers are not supported in this environment.',
    );
  });
});
