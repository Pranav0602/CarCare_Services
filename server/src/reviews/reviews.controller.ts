import { Controller, Get, Post, Param, Patch, Delete, Req, UnauthorizedException, UseGuards, Query, Body } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../common/guards/jwt.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { ReviewsService } from './reviews.service';

@Controller('reviews')
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  private userId(req: Request & { user?: { sub?: string; role?: string } }): string {
    const id = req.user?.sub;
    if (!id) throw new UnauthorizedException('Unauthorized');
    return id;
  }

  @Get('garages/:garageId')
  async listByGarage(
    @Param('garageId') garageId: string,
    @Query() query: { page?: string; limit?: string },
  ) {
    return this.reviews.listByGarage(garageId, {
      page: query.page ? Number(query.page) : undefined,
      limit: query.limit ? Number(query.limit) : undefined,
    });
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  async create(
    @Req() req: Request & { user?: { sub?: string } },
    @Body() dto: { serviceRequestId: string; rating: number; comment?: string },
  ) {
    return this.reviews.create(this.userId(req), dto);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  async update(
    @Req() req: Request & { user?: { sub?: string } },
    @Param('id') id: string,
    @Body() dto: { rating?: number; comment?: string },
  ) {
    return this.reviews.update(id, this.userId(req), dto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  async delete(@Req() req: Request & { user?: { sub?: string } }, @Param('id') id: string) {
    await this.reviews.delete(id, this.userId(req));
    return { ok: true };
  }

  @Post(':id/reply')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('GARAGE_OWNER', 'ADMIN')
  async reply(@Req() req: Request & { user?: { sub?: string; role?: string } }, @Param('id') id: string, @Body() dto: { reply?: string; garageReply?: string }) {
    return this.reviews.reply(id, this.userId(req), dto.reply ?? dto.garageReply ?? '', req.user?.role);
  }
}

