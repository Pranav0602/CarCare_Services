/**
 * Uploads files to presigned PUT URLs. Returns the permanent object URLs
 * (the presigned URL minus its query string) for the uploaded objects.
 */

export interface UploadAsset {
  uri: string;
  type?: string;
  name?: string;
}

export interface PresignedUploader {
  presigned: (dto: { type: 'issue-images' | 'garage-media' | 'avatar' | 'invoice' | 'customer-photo' | 'verification-doc'; contextId?: string; count?: number; mimeType?: string }) => Promise<{ urls: string[] }>;
}

/** Permanent object URL from a presigned PUT URL (strip query + fragment). */
export function objectUrlFromPresigned(presignedUrl: string): string {
  try {
    const u = new URL(presignedUrl);
    return `${u.origin}${u.pathname}`;
  } catch {
    return presignedUrl.split('?')[0];
  }
}

export async function uploadFilesToUrls(urls: string[], files: UploadAsset[]): Promise<string[]> {
  const uploaded: string[] = [];
  const count = Math.min(urls.length, files.length);
  for (let i = 0; i < count; i++) {
    const url = urls[i];
    const file = files[i];
    const res = await fetch(url, { method: 'PUT', body: await toBlob(file) });
    if (!res.ok) throw new Error(`Upload failed: ${res.status}`);
    uploaded.push(objectUrlFromPresigned(url));
  }
  return uploaded;
}

async function toBlob(file: UploadAsset): Promise<Blob> {
  const res = await fetch(file.uri);
  if (!res.ok) throw new Error(`Could not read local file: ${res.status}`);
  const buf = await res.arrayBuffer();
  return file.type && file.type !== 'application/octet-stream' ? new Blob([buf], { type: file.type }) : new Blob([buf]);
}

/** Upload pending photos for a booking. Throws on any upload error (caller keeps draft). */
export async function uploadPendingPhotos(
  uploadsApi: PresignedUploader,
  contextId: string,
  photos: UploadAsset[],
  type: 'issue-images' | 'customer-photo' = 'issue-images',
): Promise<string[]> {
  if (!photos.length) return [];
  const { urls } = await uploadsApi.presigned({
    type,
    contextId,
    count: photos.length,
    mimeType: photos[0]?.type ?? 'image/jpeg',
  });
  if (!urls?.length) throw new Error('No upload URLs returned');
  return uploadFilesToUrls(urls, photos);
}
