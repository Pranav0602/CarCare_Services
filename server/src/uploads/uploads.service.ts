import { Injectable, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomUUID } from 'crypto';

export type UploadType = 'issue-images' | 'garage-media' | 'avatar' | 'invoice' | 'customer-photo' | 'verification-doc';

@Injectable()
export class UploadsService {
  private readonly s3: S3Client;
  private readonly bucket: string;
  private readonly hasCredentials: boolean;

  constructor(private readonly config: ConfigService) {
    this.bucket = config.get('S3_BUCKET', 'car-care-images');
    const accessKey = config.get('S3_ACCESS_KEY_ID');
    const secretKey = config.get('S3_SECRET_ACCESS_KEY');
    this.hasCredentials = Boolean(accessKey && secretKey);
    this.s3 = new S3Client({
      region: config.get('S3_REGION', 'us-east-1'),
      credentials: this.hasCredentials ? { accessKeyId: accessKey as string, secretAccessKey: secretKey as string } : undefined,
    });
  }

  keyFor(type: UploadType, contextId: string, filename = 'image.jpg', extension = 'jpg'): string {
    const safe = filename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 100);
    return `${this.prefixFor(type, contextId)}/${Date.now()}-${randomUUID()}-${safe}.${extension}`;
  }

  private prefixFor(type: UploadType, contextId: string): string {
    switch (type) {
      case 'issue-images':
        return `customer-photos/${contextId}`;
      case 'garage-media':
        return `garage-media/${contextId}`;
      case 'avatar':
        return `avatars/${contextId}`;
      case 'invoice':
        return `invoices/${contextId}`;
      case 'customer-photo':
        return `customer-photos/${contextId}`;
      case 'verification-doc':
        return `verification-docs/${contextId}`;
    }
  }

  async presignPut(key: string, contentType: string, ttlSeconds = 900): Promise<string> {
    if (!this.hasCredentials) {
      throw new BadRequestException('S3 credentials are not configured');
    }
    const url = await getSignedUrl(
      this.s3,
      new PutObjectCommand({ Bucket: this.bucket, Key: key, ContentType: contentType }),
      { expiresIn: Math.max(5, Math.min(604800, ttlSeconds)) },
    );
    return url;
  }

  async generatePresignedUrls(type: UploadType, contextId: string, count = 1, mimeType = 'image/jpeg'): Promise<string[]> {
    const urls: string[] = [];
    for (let i = 0; i < count; i++) {
      const extension = mimeType.includes('png') ? 'png' : mimeType.includes('webp') ? 'webp' : 'jpg';
      const key = this.keyFor(type, contextId, `upload-${i}`, extension);
      urls.push(await this.presignPut(key, mimeType));
    }
    return urls;
  }
}
