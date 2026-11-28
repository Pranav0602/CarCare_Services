/**
 * Uploads files to presigned PUT URLs and returns the local asset URIs.
 */
export interface UploadAsset {
  uri: string;
  type?: string;
}

export async function uploadFilesToUrls(urls: string[], files: UploadAsset[]): Promise<string[]> {
  const uploaded: string[] = [];
  const count = Math.min(urls.length, files.length);
  for (let i = 0; i < count; i++) {
    const url = urls[i];
    const file = files[i];
    const res = await fetch(url, { method: 'PUT', body: await toBlob(file) });
    if (!res.ok) throw new Error(`Upload failed: ${res.status}`);
    uploaded.push(file.uri);
  }
  return uploaded;
}

async function toBlob(file: UploadAsset): Promise<Blob> {
  if (file.type && file.type !== 'application/octet-stream') {
    return new Blob([await (await fetch(file.uri)).arrayBuffer()], { type: file.type });
  }
  return new Blob([await (await fetch(file.uri)).arrayBuffer()]);
}
