import { Controller, Delete, Get, Post, Put, Req, UseGuards, Param, Body } from '@nestjs/common';
import { Request } from 'express';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { JwtAuthGuard } from '../common/guards/jwt.guard';
import { ServicesService, CreateGarageServiceDto, UpdateGarageServiceDto } from './services.service';

@Controller('services')
export class ServicesController {
  constructor(private readonly services: ServicesService) {}

  private userId(req: Request & { user?: { sub?: string } }): string {
    const id = req.user?.sub;
    if (!id) throw new Error('Unauthorized');
    return id;
  }

  @Get('catalog')
  async listCatalog() {
    return this.services.listCatalog();
  }

  @Get('garage/:garageId')
  async listForGarage(@Param('garageId') garageId: string) {
    return this.services.listForGarage(garageId);
  }

  @Post('garage/:garageId')
  @UseGuards(JwtAuthGuard)
  @UseGuards(RolesGuard)
  @Roles('GARAGE_OWNER')
  async createService(
    @Req() req: Request & { user?: { sub?: string } },
    @Param('garageId') garageId: string,
    @Body() dto: CreateGarageServiceDto,
  ) {
    void this.userId(req);
    return this.services.createService(garageId, dto);
  }

  @Put('garage/:garageId/:serviceId')
  @UseGuards(JwtAuthGuard)
  @UseGuards(RolesGuard)
  @Roles('GARAGE_OWNER')
  async updateService(
    @Param('garageId') garageId: string,
    @Param('serviceId') serviceId: string,
    @Body() dto: UpdateGarageServiceDto,
  ) {
    return this.services.updateService(garageId, serviceId, dto);
  }

  @Delete('garage/:garageId/:serviceId')
  @UseGuards(RolesGuard)
  @Roles('GARAGE_OWNER')
  async deleteService(@Param('garageId') garageId: string, @Param('serviceId') serviceId: string) {
    await this.services.deleteService(garageId, serviceId);
    return { ok: true };
  }
}

