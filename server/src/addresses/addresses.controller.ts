import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../common/guards/jwt.guard';
import { AddressesService } from './addresses.service';
import { CreateAddressDto, UpdateAddressDto } from './dtos/address-dtos';

@Controller('addresses')
@UseGuards(JwtAuthGuard)
export class AddressesController {
  constructor(private readonly addresses: AddressesService) {}

  private userId(req: Request & { user?: { sub?: string } }): string {
    const id = req.user?.sub;
    if (!id) throw new UnauthorizedException('Unauthorized');
    return id;
  }

  @Get()
  async list(@Req() req: Request & { user?: { sub?: string } }) {
    return this.addresses.listForCustomer(this.userId(req));
  }

  @Post()
  async create(@Req() req: Request & { user?: { sub?: string } }, @Body() dto: CreateAddressDto) {
    return this.addresses.create(this.userId(req), dto);
  }

  @Get(':id')
  async getOne(@Req() req: Request & { user?: { sub?: string } }, @Param('id') id: string) {
    return this.addresses.findOne(this.userId(req), id);
  }

  @Patch(':id')
  async update(@Req() req: Request & { user?: { sub?: string } }, @Param('id') id: string, @Body() dto: UpdateAddressDto) {
    return this.addresses.update(this.userId(req), id, dto);
  }

  @Delete(':id')
  async remove(@Req() req: Request & { user?: { sub?: string } }, @Param('id') id: string) {
    await this.addresses.remove(this.userId(req), id);
    return { ok: true };
  }

  @Post(':id/default')
  async setDefault(@Req() req: Request & { user?: { sub?: string } }, @Param('id') id: string) {
    return this.addresses.setDefault(this.userId(req), id);
  }
}
