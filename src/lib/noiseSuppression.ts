import { loadRnnoise, RnnoiseWorkletNode } from '@sapphi-red/web-noise-suppressor';
import rnnoiseWasmUrl from '@sapphi-red/web-noise-suppressor/rnnoise.wasm?url';
import rnnoiseSimdWasmUrl from '@sapphi-red/web-noise-suppressor/rnnoise_simd.wasm?url';
import rnnoiseWorkletUrl from '@sapphi-red/web-noise-suppressor/rnnoiseWorklet.js?url';

let cachedWasmBinary: ArrayBuffer | null = null;

async function getRnnoiseWasmBinary(): Promise<ArrayBuffer> {
  if (!cachedWasmBinary) {
    cachedWasmBinary = await loadRnnoise({
      url: rnnoiseWasmUrl,
      simdUrl: rnnoiseSimdWasmUrl,
    });
  }
  return cachedWasmBinary;
}

export interface NoiseSuppressedStream {
  stream: MediaStream;
  cleanup: () => void;
}

/**
 * Routes a raw MediaStream's audio track through RNNoise (@sapphi-red/web-noise-suppressor)
 * while preserving any video tracks. Falls back to the raw stream if AudioWorklet is unavailable.
 */
export async function applyNoiseSuppression(
  rawStream: MediaStream,
): Promise<NoiseSuppressedStream> {
  const audioTracks = rawStream.getAudioTracks();
  if (
    audioTracks.length === 0 ||
    typeof AudioContext === 'undefined' ||
    !('audioWorklet' in AudioContext.prototype)
  ) {
    return {
      stream: rawStream,
      cleanup: () => {},
    };
  }

  let ctx: AudioContext | null = null;
  let rnnoiseNode: RnnoiseWorkletNode | null = null;

  try {
    ctx = new AudioContext({ sampleRate: 48000 });
    if (!ctx.audioWorklet) {
      throw new Error('AudioWorklet unavailable');
    }
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    const [wasmBinary] = await Promise.all([
      getRnnoiseWasmBinary(),
      ctx.audioWorklet.addModule(rnnoiseWorkletUrl),
    ]);

    const source = ctx.createMediaStreamSource(rawStream);
    const destination = ctx.createMediaStreamDestination();

    rnnoiseNode = new RnnoiseWorkletNode(ctx, {
      maxChannels: 1,
      wasmBinary: wasmBinary.slice(0),
    });

    source.connect(rnnoiseNode);
    rnnoiseNode.connect(destination);

    const processedStream = new MediaStream([
      ...destination.stream.getAudioTracks(),
      ...rawStream.getVideoTracks(),
    ]);

    const cleanup = () => {
      try {
        source.disconnect();
      } catch {
        // ignore disconnect errors on teardown
      }
      try {
        rnnoiseNode?.disconnect();
        rnnoiseNode?.destroy();
      } catch {
        // ignore node teardown errors
      }
      void ctx?.close();
    };

    return { stream: processedStream, cleanup };
  } catch {
    void ctx?.close();
    return {
      stream: rawStream,
      cleanup: () => {},
    };
  }
}
