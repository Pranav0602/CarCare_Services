import { Body, Controller, Get, Param, Patch, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../common/guards/jwt.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { QuotesService } from './quotes.service';
import { UpdateQuoteDto } from '../service-requests/dtos/quote-dtos';

type AuthedReq = Request & { user?: { sub?: string; role?: string } };

@Controller('service-requests')
export class QuotesController {
  constructor(private readonly quotes: QuotesService) {}

  @Get(':id/quotes')
  @UseGuards(JwtAuthGuard)
  async listQuotes(@Req() req: AuthedReq, @Param('id') id: string) {
    const role = (req.user?.role ?? 'CUSTOMER') as 'CUSTOMER' | 'GARAGE_OWNER' | 'ADMIN';
    if (!req.user?.sub) throw new UnauthorizedException('Unauthorized');
    return this.quotes.getQuotesForViewer(id, req.user.sub, role);
  }
}

@Controller('quotes')
export class QuotePatchController {
  constructor(private readonly quotes: QuotesService) {}

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('GARAGE_OWNER', 'ADMIN')
  async updateQuote(@Req() req: AuthedReq, @Param('id') id: string, @Body() dto: UpdateQuoteDto) {
    if (!req.user?.sub) throw new UnauthorizedException('Unauthorized');
    return this.quotes.updateQuote(id, dto, { userId: req.user.sub, role: req.user?.role });
  }
}
