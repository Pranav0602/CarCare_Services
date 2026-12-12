import { Body, Controller, Delete, Get, Param, Post, Put, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../common/guards/jwt.guard';
import { VehiclesService } from './vehicles.service';
import { CreateVehicleDto, UpdateVehicleDto } from './dtos/vehicle-dtos';

@Controller('vehicles')
export class VehiclesController {
  constructor(private readonly vehicles: VehiclesService) {}

  private userId(req: Request & { user?: { sub?: string } }): string {
    const id = req.user?.sub;
    if (!id) throw new Error('Unauthorized');
    return id;
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  async listVehicles(@Req() req: Request & { user?: { sub?: string } }) {
    return this.vehicles.findAllByCustomer(this.userId(req));
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  async createVehicle(@Req() req: Request & { user?: { sub?: string } }, @Body() dto: CreateVehicleDto) {
    return this.vehicles.create(this.userId(req), dto);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  async getVehicle(@Req() req: Request & { user?: { sub?: string } }, @Param('id') id: string) {
    return this.vehicles.findById(id, this.userId(req));
  }

  @Put(':id')
  @UseGuards(JwtAuthGuard)
  async updateVehicle(
    @Req() req: Request & { user?: { sub?: string } },
    @Param('id') id: string,
    @Body() dto: UpdateVehicleDto,
  ) {
    return this.vehicles.update(id, this.userId(req), dto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  async deleteVehicle(@Req() req: Request & { user?: { sub?: string } }, @Param('id') id: string) {
    await this.vehicles.delete(id, this.userId(req));
    return { ok: true };
  }
}

