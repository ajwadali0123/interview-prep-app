import { pipeline } from '@huggingface/transformers';

type AsrPipeline = (
  audio: Float32Array,
  options?: { chunk_length_s?: number; stride_length_s?: number },
) => Promise<{ text: string }>;

let transcriberPromise: Promise<AsrPipeline> | null = null;

async function getTranscriber(onProgress?: (info: unknown) => void): Promise<AsrPipeline> {
  if (!transcriberPromise) {
    transcriberPromise = (pipeline as unknown as (
      task: string,
      model: string,
      opts?: Record<string, unknown>,
    ) => Promise<AsrPipeline>)('automatic-speech-recognition', 'onnx-community/whisper-tiny.en', {
      dtype: 'q8',
      progress_callback: onProgress,
    });
  }
  return transcriberPromise;
}

self.addEventListener('message', async (event: MessageEvent<{ id: string; audio: Float32Array }>) => {
  const { id, audio } = event.data;

  try {
    const transcriber = await getTranscriber((info) => {
      self.postMessage({ id, type: 'progress', info });
    });

    self.postMessage({ id, type: 'status', message: 'Transcribing audio...' });

    const result = await transcriber(audio, {
      chunk_length_s: 30,
      stride_length_s: 5,
    });

    self.postMessage({ id, type: 'complete', text: (result?.text ?? '').trim() });
  } catch (err) {
    transcriberPromise = null;
    self.postMessage({
      id,
      type: 'error',
      error: err instanceof Error ? err.message : 'Offline transcription failed.',
    });
  }
});
