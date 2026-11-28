import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { DatabaseService } from '../infra/database/database.service';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt.guard';
import { RateLimitGuard } from '../common/guards/rate-limit.guard';
import { RateLimit } from '../common/decorators/rate-limit.decorator';
import { GaragesService, NearbyGarage, SearchGaragesDto } from './garages.service';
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

@Controller('garages')
export class GaragesController {
  constructor(private readonly db: DatabaseService, private readonly garages: GaragesService) {}

  private getUserId(req: Request & { user?: { sub?: string } }): string {
    const id = req.user?.sub;
    if (!id) throw new Error('Unauthorized');
    return id;
  }

  @Get()
  @UseGuards(RateLimitGuard)
  @RateLimit({ key: 'garages.search-nearby', limit: 60, ttlSeconds: 60 })
  async searchNearby(@Query() query: Record<string, unknown>): Promise<NearbyGarage[]> {
    const dto = parseQuery(query);
    if (!dto.latitude || !dto.longitude) {
      throw new BadRequestException('latitude and longitude are required');
    }
    return this.garages.searchNearby(dto);
  }

  @Get(':id')
  async getGarage(@Param('id') id: string) {
    return this.garages.getGarageWithServices(id);
  }

  @Get(':id/services')
  async listServices(@Param('id') id: string) {
    return this.garages.listGarageServices(id);
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  @UseGuards(RolesGuard)
  @Roles('GARAGE_OWNER')
  async createGarage(
    @Req() req: Request & { user?: { sub?: string } },
    @Body() dto: {
      name: string;
      description?: string;
      phone?: string;
      address?: string;
      latitude?: number;
      longitude?: number;
      operatingHours?: Record<string, Array<{ open: string; close: string }>>;
      isVerified?: boolean;
    },
  ) {
    return this.garages.createGarage(this.getUserId(req), dto);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  @UseGuards(RolesGuard)
  @Roles('GARAGE_OWNER')
  async updateGarage(
    @Req() req: Request & { user?: { sub?: string } },
    @Param('id') id: string,
    @Body() dto: Partial<{
      name: string;
      description: string;
      phone: string;
      address: string;
      latitude: number;
      longitude: number;
      operatingHours: unknown;
      isVerified: boolean;
    }>,
  ) {
    const garage = await this.garages.findById(id);
    const userId = this.getUserId(req);
    if (garage.ownerId !== userId) {
      throw new Error('Not the garage owner');
    }
    return this.garages.updateGarage(id, dto);
  }
}

export type { User };

