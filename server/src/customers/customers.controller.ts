import { Body, Controller, Get, Post, Put, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { CustomersService, UpdateProfileDto } from './customers.service';
export { UpdateProfileDto };
import { JwtAuthGuard } from '../common/guards/jwt.guard';

@Controller('customers')
export class CustomersController {
  constructor(private readonly customersService: CustomersService) {}

  private userId(req: Request & { user?: { sub?: string } }): string {
    const id = req.user?.sub;
    if (!id) throw new UnauthorizedException('Unauthorized');
    return id;
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  async getProfile(@Req() req: Request & { user?: { sub?: string } }) {
    return this.customersService.getProfile(this.userId(req));
  }

  @Put('me')
  @UseGuards(JwtAuthGuard)
  async updateProfile(@Req() req: Request & { user?: { sub?: string } }, @Body() dto: UpdateProfileDto) {
    return this.customersService.updateProfile(this.userId(req), dto);
  }

  @Post('me/devices')
  @UseGuards(JwtAuthGuard)
  async registerDevice(@Req() req: Request & { user?: { sub?: string } }, @Body() dto: { deviceToken: string }) {
    await this.customersService.registerPushToken(this.userId(req), dto.deviceToken);
    return { ok: true };
  }
}

