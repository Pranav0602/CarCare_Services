import { Controller, Get, Param, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../common/guards/jwt.guard';
import { QuotesService } from './quotes.service';

@Controller('service-requests')
export class QuotesController {
  constructor(private readonly quotes: QuotesService) {}

  @Get(':id/quotes')
  @UseGuards(JwtAuthGuard)
  async listQuotes(@Req() req: Request & { user?: { sub?: string; role?: string } }, @Param('id') id: string) {
    const role = (req.user?.role ?? 'CUSTOMER') as 'CUSTOMER' | 'GARAGE_OWNER' | 'ADMIN';
    return this.quotes.getQuotesForViewer(id, req.user?.sub ?? '', role);
  }
}

