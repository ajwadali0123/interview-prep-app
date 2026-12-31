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
  notes?: string;
  transcript?: string;
  hasVideo: boolean;
  mimeType: string;
  durationMs: number;
  starred: boolean;
  createdAt: number;
  fileName: string;
}

export interface StoredMockInterviewMeta {
  id: string;
  label?: string;
  questionIds: string[];
  questionTitles: string[];
  notes?: string;
  transcript?: string;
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
  mockInterviews?: StoredMockInterviewMeta[];
}

export interface LoadedLibraryPayload {
  questions: Array<StoredQuestionMeta & { bytes: Uint8Array }>;
  responses: Array<StoredResponseMeta & { bytes: Uint8Array }>;
  mockInterviews?: Array<StoredMockInterviewMeta & { bytes: Uint8Array }>;
}

export interface ElectronFSBridge {
  pickDirectory: () => Promise<string | null>;
  loadLibrary: (dirPath: string) => Promise<LoadedLibraryPayload>;
  loadLibraryIndex?: (dirPath: string) => Promise<LibraryIndex>;
  readMediaFile?: (dirPath: string, fileName: string) => Promise<Uint8Array>;
  loadDefaultLibrary: () => Promise<LoadedLibraryPayload>;
  saveLibraryIndex: (dirPath: string, indexData: LibraryIndex) => Promise<void>;
  saveMediaFile: (dirPath: string, fileName: string, bytes: Uint8Array) => Promise<void>;
  deleteMediaFiles: (dirPath: string, fileNames: string[]) => Promise<void>;
  exportDirectory?: (sourceDir: string, destDir: string) => Promise<{ filesCopied: number }>;
}

export interface AppUpdateInfo {
  updateAvailable: boolean;
  currentVersion: string;
  latestVersion: string;
  releaseUrl: string;
  assetName: string | null;
  assetUrl: string | null;
}

declare global {
  interface Window {
    electronEnv?: {
      platform: string;
      uninstallApp?: () => Promise<{ scheduled: boolean; isPackaged: boolean }>;
      checkForUpdate?: () => Promise<AppUpdateInfo>;
      installUpdate?: (
        assetUrl: string | null,
        assetName: string | null,
        releaseUrl: string,
      ) => Promise<{ started: boolean; reason?: string }>;
    };
    electronFS?: ElectronFSBridge;
  }
}

export {};
