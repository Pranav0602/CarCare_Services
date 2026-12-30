import { Body, Controller, ForbiddenException, Post, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { eq } from 'drizzle-orm';
import { JwtAuthGuard } from '../common/guards/jwt.guard';
import { UploadsService, UploadType } from './uploads.service';
import { DatabaseService } from '../infra/database/database.service';
import { garages as garagesTable, serviceRequests as serviceRequestsTable } from '../infra/database/schema';

const TYPE_ROLES: Record<UploadType, string[]> = {
  'issue-images': ['CUSTOMER', 'GARAGE_OWNER', 'ADMIN'],
  'customer-photo': ['CUSTOMER', 'GARAGE_OWNER', 'ADMIN'],
  avatar: ['CUSTOMER', 'GARAGE_OWNER', 'ADMIN'],
  'garage-media': ['GARAGE_OWNER', 'ADMIN'],
  invoice: ['GARAGE_OWNER', 'ADMIN'],
  'verification-doc': ['GARAGE_OWNER', 'ADMIN'],
};

const VALID_TYPES = Object.keys(TYPE_ROLES) as UploadType[];

@Controller('uploads')
export class UploadsController {
  constructor(
    private readonly uploads: UploadsService,
    private readonly db: DatabaseService,
  ) {}

  private userId(req: Request & { user?: { sub?: string } }): string {
    const id = req.user?.sub;
    if (!id) throw new UnauthorizedException('Unauthorized');
    return id;
  }

  private async ownsGarage(userId: string, garageId: string): Promise<boolean> {
    const [row] = await this.db.db.select({ ownerId: garagesTable.ownerId }).from(garagesTable).where(eq(garagesTable.id, garageId)).limit(1);
    return row?.ownerId === userId;
  }

  private async ownsRequestGarage(userId: string, requestId: string): Promise<boolean> {
    const [reqRow] = await this.db.db.select({ garageId: serviceRequestsTable.garageId }).from(serviceRequestsTable).where(eq(serviceRequestsTable.id, requestId)).limit(1);
    if (!reqRow) return false;
    return this.ownsGarage(userId, reqRow.garageId);
  }

  @Post('presigned')
  @UseGuards(JwtAuthGuard)
  async presigned(
    @Req() req: Request & { user?: { sub?: string; role?: string } },
    @Body() dto: { type: UploadType; contextId?: string; count?: number; mimeType?: string },
  ): Promise<{ urls: string[] }> {
    const userId = this.userId(req);
    const role = req.user?.role ?? 'CUSTOMER';
    if (!VALID_TYPES.includes(dto.type)) throw new ForbiddenException('Unsupported upload type');
    if (!TYPE_ROLES[dto.type].includes(role)) throw new ForbiddenException(`Role ${role} cannot upload ${dto.type}`);
    const contextId = dto.contextId ?? userId;
    if (dto.type === 'garage-media' || dto.type === 'verification-doc') {
      if (role !== 'ADMIN' && !(await this.ownsGarage(userId, contextId))) {
        throw new ForbiddenException('You do not own this garage');
      }
    } else if (dto.type === 'invoice') {
      if (role !== 'ADMIN' && !(await this.ownsGarage(userId, contextId)) && !(await this.ownsRequestGarage(userId, contextId))) {
        throw new ForbiddenException('You do not own this garage');
      }
    }
    const count = Math.max(1, Math.min(50, Math.round(dto.count ?? 1)));
    const urls = await this.uploads.generatePresignedUrls(dto.type, contextId, count, dto.mimeType ?? 'image/jpeg');
    return { urls };
  }
}
