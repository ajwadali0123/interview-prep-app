export type MediaMode = 'audio' | 'audio-video';

export interface Question {
  id: string;
  title: string;
  hasVideo: boolean;
  mediaBlob?: Blob;
  mediaUrl?: string;
  loadMediaBlob?: () => Promise<Blob>;
  mimeType: string;
  durationMs: number;
  createdAt: number;
}

export interface InterviewResponse {
  id: string;
  questionId: string;
  label?: string;
  notes?: string;
  transcript?: string;
  hasVideo: boolean;
  mediaBlob?: Blob;
  mediaUrl?: string;
  loadMediaBlob?: () => Promise<Blob>;
  mimeType: string;
  durationMs: number;
  starred: boolean;
  createdAt: number;
}

export interface MockInterview {
  id: string;
  label?: string;
  questionIds: string[];
  questionTitles: string[];
  notes?: string;
  transcript?: string;
  hasVideo: boolean;
  mediaBlob?: Blob;
  mediaUrl?: string;
  loadMediaBlob?: () => Promise<Blob>;
  mimeType: string;
  durationMs: number;
  starred: boolean;
  createdAt: number;
}

export interface MediaDeviceOption {
  deviceId: string;
  label: string;
  kind: 'audioinput' | 'videoinput';
}
