export interface StoredQuestionMeta {
  id: string;
  title: string;
  hasVideo: boolean;
  mimeType: string;
  durationMs: number;
  createdAt: number;
  fileName: string;
}

export interface StoredResponseMeta {
  id: string;
  questionId: string;
  label?: string;
  hasVideo: boolean;
  mimeType: string;
  durationMs: number;
  starred: boolean;
  createdAt: number;
  fileName: string;
}

export interface LibraryIndex {
  questions: StoredQuestionMeta[];
  responses: StoredResponseMeta[];
}

export interface LoadedLibraryPayload {
  questions: Array<StoredQuestionMeta & { bytes: Uint8Array }>;
  responses: Array<StoredResponseMeta & { bytes: Uint8Array }>;
}

export interface ElectronFSBridge {
  pickDirectory: () => Promise<string | null>;
  loadLibrary: (dirPath: string) => Promise<LoadedLibraryPayload>;
  loadDefaultLibrary: () => Promise<LoadedLibraryPayload>;
  saveLibraryIndex: (dirPath: string, indexData: LibraryIndex) => Promise<void>;
  saveMediaFile: (dirPath: string, fileName: string, bytes: Uint8Array) => Promise<void>;
  deleteMediaFiles: (dirPath: string, fileNames: string[]) => Promise<void>;
}

declare global {
  interface Window {
    electronEnv?: {
      platform: string;
      uninstallApp?: () => Promise<{ scheduled: boolean; isPackaged: boolean }>;
    };
    electronFS?: ElectronFSBridge;
  }
}

export {};
