import { afterEach, describe, expect, it, vi } from 'vitest';
import { InterviewPrepDatabase } from '../db/database';
import { seedDefaultRecordingsToDb, seedNewDefaultRecordingsToDb } from '../lib/defaultRecordings';
import { copyDefaultRecordingsToDirectory, loadDirectoryLibrary } from '../lib/directoryStorage';
import type { ElectronFSBridge, LibraryIndex } from '../types/electron';

describe('defaultRecordings', () => {
  afterEach(() => {
    delete window.electronFS;
  });

  it('seeds default recordings into an empty database only once', async () => {
    window.electronFS = {
      pickDirectory: vi.fn(),
      loadLibrary: vi.fn(),
      loadDefaultLibrary: vi.fn().mockResolvedValue({
        questions: [
          {
            id: 'q-def-1',
            title: 'Q1. Intro',
            hasVideo: false,
            mimeType: 'audio/webm',
            durationMs: 5000,
            createdAt: 1000,
            fileName: 'q_q-def-1.webm',
            bytes: new Uint8Array([1, 2, 3]),
          },
        ],
        responses: [
          {
            id: 'r-def-1',
            questionId: 'q-def-1',
            hasVideo: true,
            mimeType: 'video/webm',
            durationMs: 8000,
            starred: false,
            createdAt: 2000,
            fileName: 'r_r-def-1.webm',
            bytes: new Uint8Array([4, 5, 6]),
          },
        ],
      }),
      saveLibraryIndex: vi.fn(),
      saveMediaFile: vi.fn(),
      deleteMediaFiles: vi.fn(),
    };

    const testDb = new InterviewPrepDatabase(`SeedDB_${crypto.randomUUID()}`);
    const seededFirst = await seedDefaultRecordingsToDb(testDb);
    expect(seededFirst).toBe(true);
    expect(await testDb.questions.count()).toBe(1);
    expect(await testDb.responses.count()).toBe(1);

    const seededSecond = await seedDefaultRecordingsToDb(testDb);
    expect(seededSecond).toBe(false);
  });

  it('adds newly added default recordings while skipping already-seeded IDs', async () => {
    const loadDefaultLibrary = vi.fn().mockResolvedValue({
      questions: [
        {
          id: 'q-def-1',
          title: 'Q1. Intro',
          hasVideo: false,
          mimeType: 'audio/webm',
          durationMs: 5000,
          createdAt: 1000,
          fileName: 'q_q-def-1.webm',
          bytes: new Uint8Array([1, 2, 3]),
        },
        {
          id: 'q-def-2',
          title: 'Q2. New Question',
          hasVideo: false,
          mimeType: 'audio/webm',
          durationMs: 6000,
          createdAt: 2000,
          fileName: 'q_q-def-2.webm',
          bytes: new Uint8Array([4, 5, 6]),
        },
      ],
      responses: [],
    });

    window.electronFS = {
      pickDirectory: vi.fn(),
      loadLibrary: vi.fn(),
      loadDefaultLibrary,
      saveLibraryIndex: vi.fn(),
      saveMediaFile: vi.fn(),
      deleteMediaFiles: vi.fn(),
    };

    const testDb = new InterviewPrepDatabase(`IncrementalDB_${crypto.randomUUID()}`);
    // Simulate q-def-1 was already seeded previously (and even deleted by user)
    const added = await seedNewDefaultRecordingsToDb(testDb, ['q-def-1']);
    expect(added).toEqual(['q-def-2']);
    expect(await testDb.questions.get('q-def-1')).toBeUndefined();
    expect((await testDb.questions.get('q-def-2'))?.title).toBe('Q2. New Question');
  });

  it('copies default recordings into a chosen local directory without overwriting existing ones', async () => {
    let index: LibraryIndex = { questions: [], responses: [] };
    const media = new Map<string, Uint8Array>();

    const bridge: ElectronFSBridge = {
      pickDirectory: vi.fn(),
      loadLibrary: vi.fn(async () => ({
        questions: index.questions.map((q) => ({ ...q, bytes: media.get(q.fileName)! })),
        responses: index.responses.map((r) => ({ ...r, bytes: media.get(r.fileName)! })),
      })),
      loadDefaultLibrary: vi.fn(),
      saveLibraryIndex: vi.fn(async (_dir, next) => {
        index = next;
      }),
      saveMediaFile: vi.fn(async (_dir, fileName, bytes) => {
        media.set(fileName, bytes);
      }),
      deleteMediaFiles: vi.fn(),
    };

    window.electronFS = bridge;
    const target = { kind: 'electron' as const, path: '/mock/dir' };

    const defaults = {
      questions: [
        {
          id: 'q-def-1',
          title: 'Q1. Intro',
          hasVideo: false,
          mimeType: 'audio/webm',
          durationMs: 5000,
          createdAt: 1000,
          mediaBlob: new Blob(['q1'], { type: 'audio/webm' }),
        },
      ],
      responses: [],
      index: {
        questions: [
          {
            id: 'q-def-1',
            title: 'Q1. Intro',
            hasVideo: false,
            mimeType: 'audio/webm',
            durationMs: 5000,
            createdAt: 1000,
            fileName: 'q_q-def-1.webm',
          },
        ],
        responses: [],
      },
    };

    await copyDefaultRecordingsToDirectory(target, defaults);
    const loaded = await loadDirectoryLibrary(target);
    expect(loaded.questions).toHaveLength(1);
    expect(loaded.questions[0].title).toBe('Q1. Intro');
  });
});
