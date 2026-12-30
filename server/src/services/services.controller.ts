import { Controller, Delete, Get, Post, Put, Req, UnauthorizedException, UseGuards, Param, Body } from '@nestjs/common';
import { Request } from 'express';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { JwtAuthGuard } from '../common/guards/jwt.guard';
import { ServicesService } from './services.service';
import { CreateGarageServiceDto, UpdateGarageServiceDto } from './dtos/service-dtos';

type AuthedReq = Request & { user?: { sub?: string; role?: string } };

@Controller('services')
export class ServicesController {
  constructor(private readonly services: ServicesService) {}

  private actor(req: AuthedReq) {
    const id = req.user?.sub;
    if (!id) throw new UnauthorizedException('Unauthorized');
    return { userId: id, role: req.user?.role };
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
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('GARAGE_OWNER', 'ADMIN')
  async createService(@Req() req: AuthedReq, @Param('garageId') garageId: string, @Body() dto: CreateGarageServiceDto) {
    return this.services.createService(garageId, dto, this.actor(req));
  }

  @Put('garage/:garageId/:serviceId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('GARAGE_OWNER', 'ADMIN')
  async updateService(
    @Req() req: AuthedReq,
    @Param('garageId') garageId: string,
    @Param('serviceId') serviceId: string,
    @Body() dto: UpdateGarageServiceDto,
  ) {
    return this.services.updateService(garageId, serviceId, dto, this.actor(req));
  }

  @Delete('garage/:garageId/:serviceId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('GARAGE_OWNER', 'ADMIN')
  async deleteService(@Req() req: AuthedReq, @Param('garageId') garageId: string, @Param('serviceId') serviceId: string) {
    await this.services.deleteService(garageId, serviceId, this.actor(req));
    return { ok: true };
  }
}
