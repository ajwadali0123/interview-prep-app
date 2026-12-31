export interface MediaBacked {
  mediaBlob?: Blob;
  mediaUrl?: string;
  loadMediaBlob?: () => Promise<Blob>;
}

export function buildElectronMediaUrl(dirPath: string, fileName: string): string {
  const params = new URLSearchParams({
    dir: dirPath,
    file: fileName,
  });
  return `iprep-media://media/?${params.toString()}`;
}

export async function resolveMediaBlob(item: MediaBacked): Promise<Blob> {
  if (item.mediaBlob) return item.mediaBlob;
  if (item.loadMediaBlob) return item.loadMediaBlob();
  if (item.mediaUrl) {
    const res = await fetch(item.mediaUrl);
    if (!res.ok) {
      throw new Error(`Failed to load media (${res.status})`);
    }
    return res.blob();
  }
  throw new Error('Media source unavailable');
}
