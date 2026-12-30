const TARGET_SAMPLE_RATE = 16000;

/**
 * Decodes an audio/video Blob into a 16 kHz mono Float32Array suitable for Whisper.
 */
export async function decodeBlobToMono16k(blob: Blob): Promise<Float32Array> {
  if (typeof AudioContext === 'undefined' || typeof OfflineAudioContext === 'undefined') {
    throw new Error('Web Audio API is required for offline transcription.');
  }

  const arrayBuffer = await blob.arrayBuffer();
  const audioCtx = new AudioContext();
  let decoded: AudioBuffer;
  try {
    decoded = await audioCtx.decodeAudioData(arrayBuffer.slice(0));
  } finally {
    await audioCtx.close();
  }

  const length = Math.max(1, Math.ceil(decoded.duration * TARGET_SAMPLE_RATE));
  const offlineCtx = new OfflineAudioContext(1, length, TARGET_SAMPLE_RATE);
  const source = offlineCtx.createBufferSource();
  source.buffer = decoded;
  source.connect(offlineCtx.destination);
  source.start(0);

  const rendered = await offlineCtx.startRendering();
  return rendered.getChannelData(0);
}

let sharedWorker: Worker | null = null;

function getWhisperWorker(): Worker {
  if (!sharedWorker) {
    sharedWorker = new Worker(new URL('../workers/whisperWorker.ts', import.meta.url), {
      type: 'module',
    });
  }
  return sharedWorker;
}

export async function transcribeBlobOffline(
  blob: Blob,
  onStatus?: (message: string) => void,
): Promise<string> {
  if (typeof Worker === 'undefined') {
    throw new Error('Web Workers are not supported in this environment.');
  }

  onStatus?.('Preparing audio...');
  const audio = await decodeBlobToMono16k(blob);

  const worker = getWhisperWorker();
  const id = crypto.randomUUID();

  return new Promise<string>((resolve, reject) => {
    const handleMessage = (
      event: MessageEvent<{
        id: string;
        type: 'progress' | 'status' | 'complete' | 'error';
        message?: string;
        text?: string;
        error?: string;
        info?: { status?: string; progress?: number };
      }>,
    ) => {
      const data = event.data;
      if (!data || data.id !== id) return;

      if (data.type === 'progress') {
        if (data.info?.status === 'progress' && typeof data.info.progress === 'number') {
          onStatus?.(`Loading Whisper model (${Math.round(data.info.progress)}%)...`);
        } else if (data.info?.status === 'initiate') {
          onStatus?.('Loading offline Whisper model...');
        }
        return;
      }

      if (data.type === 'status' && data.message) {
        onStatus?.(data.message);
        return;
      }

      worker.removeEventListener('message', handleMessage);
      worker.removeEventListener('error', handleError);

      if (data.type === 'complete') {
        resolve(data.text ?? '');
      } else if (data.type === 'error') {
        reject(new Error(data.error || 'Offline transcription failed.'));
      }
    };

    const handleError = (err: ErrorEvent) => {
      worker.removeEventListener('message', handleMessage);
      worker.removeEventListener('error', handleError);
      reject(new Error(err.message || 'Whisper worker failed.'));
    };

    worker.addEventListener('message', handleMessage);
    worker.addEventListener('error', handleError);
    worker.postMessage({ id, audio }, [audio.buffer]);
  });
}
