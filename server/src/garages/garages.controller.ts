import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt.guard';
import { RateLimitGuard } from '../common/guards/rate-limit.guard';
import { RateLimit } from '../common/decorators/rate-limit.decorator';
import { GaragesService, NearbyGarage, SearchGaragesDto } from './garages.service';
import { CreateGarageDto, UpdateGarageDto, SubmitVerificationDto } from './dtos/garage-dtos';
import { User } from '../infra/database/schema';

function parseNumber(value: unknown, fallback?: number): number | undefined {
  const num = Number(value);
  if (value === undefined || value === null || value === '') return fallback;
  return Number.isNaN(num) ? fallback : num;
}

function parseQuery(query: Record<string, unknown>): SearchGaragesDto {
  return {
    latitude: Number(query.latitude ?? query.lat ?? 0),
    longitude: Number(query.longitude ?? query.lng ?? query.lon ?? 0),
    radiusMeters: parseNumber(query.radiusMeters ?? query.radius, 5000),
    limit: parseNumber(query.limit, 20),
    offset: parseNumber(query.offset, 0),
    category: (query.category as string | undefined)?.trim() || undefined,
    serviceId: (query.serviceId as string | undefined)?.trim() || undefined,
    minRating: parseNumber(query.minRating),
    available: (query.available as string | undefined)?.toLowerCase() === 'true' ? true : undefined,
  };
}

type AuthedReq = Request & { user?: { sub?: string; role?: string } };

@Controller('garages')
export class GaragesController {
  constructor(private readonly garages: GaragesService) {}

  private getUserId(req: AuthedReq): string {
    const id = req.user?.sub;
    if (!id) throw new UnauthorizedException('Unauthorized');
    return id;
  }

  @Get()
  @UseGuards(RateLimitGuard)
  @RateLimit({ key: 'garages.search-nearby', limit: 60, ttlSeconds: 60 })
  async searchNearby(@Query() query: Record<string, unknown>): Promise<NearbyGarage[]> {
    const dto = parseQuery(query);
    if (dto.latitude == null || dto.longitude == null || Number.isNaN(dto.latitude) || Number.isNaN(dto.longitude)) {
      throw new BadRequestException('latitude and longitude are required');
    }
    return this.garages.searchNearby(dto);
  }

  /** Must precede `:id` so "mine" is not captured as an id. */
  @Get('mine')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('GARAGE_OWNER', 'ADMIN')
  async listMine(@Req() req: AuthedReq) {
    return this.garages.listMine(this.getUserId(req));
  }

  @Get(':id')
  async getGarage(@Param('id') id: string) {
    return this.garages.getGarageWithServices(id);
  }

  @Get(':id/services')
  async listServices(@Param('id') id: string) {
    return this.garages.listGarageServices(id);
  }

  @Get(':id/dashboard')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('GARAGE_OWNER', 'ADMIN')
  async dashboard(@Req() req: AuthedReq, @Param('id') id: string) {
    return this.garages.getDashboard(id, this.getUserId(req), req.user?.role);
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('GARAGE_OWNER', 'ADMIN')
  async createGarage(@Req() req: AuthedReq, @Body() dto: CreateGarageDto) {
    return this.garages.createGarage(this.getUserId(req), dto as unknown as Record<string, unknown>);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('GARAGE_OWNER', 'ADMIN')
  async updateGarage(@Req() req: AuthedReq, @Param('id') id: string, @Body() dto: UpdateGarageDto) {
    const garage = await this.garages.findById(id);
    const userId = this.getUserId(req);
    if (req.user?.role !== 'ADMIN' && garage.ownerId !== userId) {
      throw new ForbiddenException('Not the garage owner');
    }
    return this.garages.updateGarage(id, dto as unknown as Partial<User>);
  }

  @Post(':id/submit-verification')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('GARAGE_OWNER', 'ADMIN')
  async submitVerification(@Req() req: AuthedReq, @Param('id') id: string, @Body() dto: SubmitVerificationDto) {
    return this.garages.submitVerification(id, this.getUserId(req), req.user?.role, dto);
  }
}

export type { User };
