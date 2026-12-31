import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createDirectoryQuestion,
  createDirectoryResponse,
  deleteDirectoryQuestion,
  loadDirectoryLibrary,
  renameDirectoryQuestion,
  toggleDirectoryResponseStar,
} from '../lib/directoryStorage';
import type { ElectronFSBridge, LibraryIndex } from '../types/electron';

function createMockElectronFS(): ElectronFSBridge {
  let index: LibraryIndex = { questions: [], responses: [] };
  const media = new Map<string, Uint8Array>();

  return {
    pickDirectory: vi.fn().mockResolvedValue('/mock/recordings'),
    loadLibrary: vi.fn(async () => ({
      questions: index.questions
        .filter((q) => media.has(q.fileName))
        .map((q) => ({ ...q, bytes: media.get(q.fileName)! })),
      responses: index.responses
        .filter((r) => media.has(r.fileName))
        .map((r) => ({ ...r, bytes: media.get(r.fileName)! })),
    })),
    loadDefaultLibrary: vi.fn(),
    saveLibraryIndex: vi.fn(async (_dir, next) => {
      index = next;
    }),
    saveMediaFile: vi.fn(async (_dir, fileName, bytes) => {
      media.set(fileName, bytes);
    }),
    deleteMediaFiles: vi.fn(async (_dir, fileNames) => {
      for (const name of fileNames) {
        media.delete(name);
      }
    }),
  };
}

describe('directoryStorage (Electron FS bridge)', () => {
  afterEach(() => {
    delete window.electronFS;
  });

  it('saves, loads, renames, stars, and deletes questions and responses in a local folder', async () => {
    window.electronFS = createMockElectronFS();
    const target = { kind: 'electron' as const, path: '/mock/recordings' };

    const initial = await loadDirectoryLibrary(target);
    expect(initial.questions).toEqual([]);
    expect(initial.responses).toEqual([]);

    const { question, nextIndex: idx1 } = await createDirectoryQuestion(target, initial.index, {
      title: 'Tell me about yourself',
      hasVideo: false,
      mediaBlob: new Blob(['q-audio'], { type: 'audio/webm' }),
      mimeType: 'audio/webm',
      durationMs: 4000,
    });

    const idx2 = await renameDirectoryQuestion(target, idx1, question.id, 'Elevator Pitch');

    const { response, nextIndex: idx3 } = await createDirectoryResponse(target, idx2, {
      questionId: question.id,
      hasVideo: true,
      mediaBlob: new Blob(['r-video'], { type: 'video/webm' }),
      mimeType: 'video/webm',
      durationMs: 9000,
    });

    await toggleDirectoryResponseStar(target, idx3, response.id);

    const reloaded = await loadDirectoryLibrary(target);
    expect(reloaded.questions).toHaveLength(1);
    expect(reloaded.questions[0].title).toBe('Elevator Pitch');
    expect(reloaded.responses).toHaveLength(1);
    expect(reloaded.responses[0].starred).toBe(true);

    await deleteDirectoryQuestion(target, reloaded.index, question.id);
    const afterDelete = await loadDirectoryLibrary(target);
    expect(afterDelete.questions).toHaveLength(0);
    expect(afterDelete.responses).toHaveLength(0);
  });

  it('loads library via loadLibraryIndex and per-file readMediaFile when available', async () => {
    const base = createMockElectronFS();
    const indexData: LibraryIndex = {
      questions: [
        {
          id: 'q1',
          title: 'Q1',
          hasVideo: false,
          mimeType: 'audio/webm',
          durationMs: 1000,
          createdAt: 100,
          fileName: 'q_1.webm',
        },
      ],
      responses: [
        {
          id: 'r1',
          questionId: 'q1',
          hasVideo: true,
          mimeType: 'video/webm',
          durationMs: 2000,
          starred: false,
          createdAt: 200,
          fileName: 'r_1.webm',
        },
        {
          id: 'r_missing',
          questionId: 'q1',
          hasVideo: true,
          mimeType: 'video/webm',
          durationMs: 2000,
          starred: false,
          createdAt: 201,
          fileName: 'r_missing.webm',
        },
      ],
    };

    const files = new Map<string, Uint8Array>([
      ['q_1.webm', new Uint8Array([1, 2, 3])],
      ['r_1.webm', new Uint8Array([4, 5, 6])],
    ]);

    window.electronFS = {
      ...base,
      loadLibraryIndex: vi.fn().mockResolvedValue(indexData),
      readMediaFile: vi.fn(async (_dir, fileName) => {
        const bytes = files.get(fileName);
        if (!bytes) throw new Error('ENOENT');
        return bytes;
      }),
    };

    const loaded = await loadDirectoryLibrary({ kind: 'electron', path: '/mock/recordings' });
    expect(base.loadLibrary).not.toHaveBeenCalled();
    expect(window.electronFS.readMediaFile).not.toHaveBeenCalled();
    expect(loaded.questions).toHaveLength(1);
    expect(loaded.questions[0].mediaUrl).toContain('iprep-media://media/');
    expect(loaded.responses).toHaveLength(2);

    // Media bytes are only read on demand when resolving the blob
    const blob = await loaded.responses[1].loadMediaBlob!();
    expect(window.electronFS.readMediaFile).toHaveBeenCalledWith('/mock/recordings', 'r_1.webm');
    expect(blob.size).toBe(3);
  });
});
