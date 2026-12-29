import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyNoiseSuppression } from '../lib/noiseSuppression';

describe('applyNoiseSuppression', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('falls back to raw stream when AudioWorklet is unavailable', async () => {
    const rawStream = {
      getAudioTracks: () => [{ kind: 'audio' }],
      getVideoTracks: () => [],
    } as unknown as MediaStream;

    const result = await applyNoiseSuppression(rawStream);
    expect(result.stream).toBe(rawStream);
    expect(() => result.cleanup()).not.toThrow();
  });

  it('does not invoke WebIDL audioWorklet getter on AudioContext.prototype', async () => {
    class MockAudioContext {
      get audioWorklet() {
        if (this === MockAudioContext.prototype) {
          throw new TypeError('Illegal invocation');
        }
        return undefined;
      }
      close() {
        return Promise.resolve();
      }
    }

    vi.stubGlobal('AudioContext', MockAudioContext);

    const rawStream = {
      getAudioTracks: () => [{ kind: 'audio' }],
      getVideoTracks: () => [],
    } as unknown as MediaStream;

    const result = await applyNoiseSuppression(rawStream);
    expect(result.stream).toBe(rawStream);
  });
});
