import { BadRequestException, Controller, Get, Query, UseGuards } from '@nestjs/common';
import { GeoService } from './geo.service';
import { JwtAuthGuard } from '../common/guards/jwt.guard';
import { RateLimitGuard } from '../common/guards/rate-limit.guard';
import { RateLimit } from '../common/decorators/rate-limit.decorator';

@Controller('geo')
@UseGuards(JwtAuthGuard, RateLimitGuard)
@RateLimit({ key: 'geo', limit: 120, ttlSeconds: 60 })
export class GeoController {
  constructor(private readonly geo: GeoService) {}

  @Get('geocode')
  async geocode(@Query('q') q?: string) {
    return this.geo.geocode(q ?? '');
  }

  @Get('reverse')
  async reverse(@Query('latitude') latitude?: string, @Query('longitude') longitude?: string) {
    const lat = Number(latitude);
    const lng = Number(longitude);
    if (latitude === undefined || longitude === undefined || !Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      throw new BadRequestException('latitude (-90..90) and longitude (-180..180) are required');
    }
    return this.geo.reverseGeocode(lat, lng);
  }
}
