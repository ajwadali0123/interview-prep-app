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

export interface ProcessedAudioStream {
  stream: MediaStream;
  cleanup: () => void;
}

/**
 * Normalizes microphone audio to 1-channel mono (preventing one-earcup playback
 * on stereo/multi-channel mics) and optionally applies RNNoise AI noise suppression.
 */
export async function processAudioStream(
  rawStream: MediaStream,
  options: { noiseSuppression: boolean },
): Promise<ProcessedAudioStream> {
  const audioTracks = rawStream.getAudioTracks();
  if (audioTracks.length === 0 || typeof AudioContext === 'undefined') {
    return { stream: rawStream, cleanup: () => {} };
  }

  const channelCount = audioTracks[0]?.getSettings?.().channelCount;
  if (!options.noiseSuppression && channelCount === 1) {
    return { stream: rawStream, cleanup: () => {} };
  }

  let ctx: AudioContext | null = null;
  let rnnoiseNode: RnnoiseWorkletNode | null = null;

  try {
    ctx = new AudioContext({ sampleRate: 48000 });
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    const source = ctx.createMediaStreamSource(rawStream);
    const monoNode = ctx.createGain();
    monoNode.channelCount = 1;
    monoNode.channelCountMode = 'explicit';
    monoNode.channelInterpretation = 'speakers';

    const destination = ctx.createMediaStreamDestination();
    destination.channelCount = 1;
    destination.channelCountMode = 'explicit';

    source.connect(monoNode);

    if (options.noiseSuppression && 'audioWorklet' in AudioContext.prototype && ctx.audioWorklet) {
      const [wasmBinary] = await Promise.all([
        getRnnoiseWasmBinary(),
        ctx.audioWorklet.addModule(rnnoiseWorkletUrl),
      ]);

      rnnoiseNode = new RnnoiseWorkletNode(ctx, {
        maxChannels: 1,
        wasmBinary: wasmBinary.slice(0),
      });

      monoNode.connect(rnnoiseNode);
      rnnoiseNode.connect(destination);
    } else {
      monoNode.connect(destination);
    }

    const processedStream = new MediaStream([
      ...destination.stream.getAudioTracks(),
      ...rawStream.getVideoTracks(),
    ]);

    const cleanup = () => {
      try {
        source.disconnect();
        monoNode.disconnect();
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
    return { stream: rawStream, cleanup: () => {} };
  }
}

export async function applyNoiseSuppression(
  rawStream: MediaStream,
): Promise<ProcessedAudioStream> {
  return processAudioStream(rawStream, { noiseSuppression: true });
}
