import { Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../common/guards/jwt.guard';
import { UploadsService, UploadType } from './uploads.service';

@Controller('uploads')
export class UploadsController {
  constructor(private readonly uploads: UploadsService) {}

  private userId(req: Request & { user?: { sub?: string } }): string {
    const id = req.user?.sub;
    if (!id) throw new Error('Unauthorized');
    return id;
  }

  /**
   * Returns presigned PUT URLs for direct client uploads (S3).
   * Body: { type: 'issue-images' | 'garage-media' | 'avatar' | 'invoice' | 'customer-photo',
   *         contextId?: string, count?: number, mimeType?: string }
   */
  @Post('presigned')
  @UseGuards(JwtAuthGuard)
  async presigned(
    @Req() req: Request & { user?: { sub?: string } },
    @Body() dto: { type: UploadType; contextId?: string; count?: number; mimeType?: string },
  ): Promise<{ urls: string[] }> {
    const contextId = dto.contextId ?? this.userId(req);
    const count = Math.max(1, Math.min(50, Math.round(dto.count ?? 1)));
    const urls = await this.uploads.generatePresignedUrls(dto.type, contextId, count, dto.mimeType ?? 'image/jpeg');
    return { urls };
  }
}

