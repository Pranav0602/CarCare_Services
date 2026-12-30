import { Body, Controller, Post, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../common/guards/jwt.guard';
import { CustomersService } from '../customers/customers.service';

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly customers: CustomersService) {}

  @Post('devices')
  @UseGuards(JwtAuthGuard)
  async registerDevice(@Req() req: Request & { user?: { sub?: string } }, @Body() dto: { deviceToken: string }) {
    const id = req.user?.sub;
    if (!id) throw new UnauthorizedException('Unauthorized');
    await this.customers.registerPushToken(id, dto.deviceToken);
    return { ok: true };
  }
}
