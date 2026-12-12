import { Body, Controller, Get, NotFoundException, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { BadRequestException } from '@nestjs/common';
import { Request } from 'express';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { JwtAuthGuard } from '../common/guards/jwt.guard';
import { ServiceRequestsService, MarkStageDto } from './service-requests.service';
import { CreateServiceRequestDto } from './dtos/service-request-dtos';
import { DatabaseService } from '../infra/database/database.service';
import { garages as garagesTable, quotes as quotesTable, ServiceRequest } from '../infra/database/schema';
import { ServiceRequestWithGarage } from './service-requests.service';
import { eq } from 'drizzle-orm';

interface MsgBody {
  content: string;
  mediaUrls?: string[];
}

@Controller('service-requests')
export class ServiceRequestsController {
  constructor(private readonly svc: ServiceRequestsService, private readonly db: DatabaseService) {}

  private userId(req: Request & { user?: { sub?: string } }): string {
    const id = req.user?.sub;
    if (!id) throw new NotFoundException('Unauthorized');
    return id;
  }

  private async enrichOne(request: ServiceRequest): Promise<ServiceRequestWithGarage> {
    const [garage] = await this.db.db.select().from(garagesTable).where(eq(garagesTable.id, request.garageId)).limit(1);
    return { ...request, garageName: garage?.name ?? '' } as ServiceRequestWithGarage;
  }

  // ------------------------------------------------------------------ customer

  @Post()
  @UseGuards(JwtAuthGuard)
  async create(@Req() req: Request & { user?: { sub?: string } }, @Body() dto: CreateServiceRequestDto) {
    const request = await this.svc.create(this.userId(req), dto);
    return this.enrichOne(request);
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  async list(
    @Req() req: Request & { user?: { sub?: string } },
    @Query() query: { status?: string; limit?: string; offset?: string },
  ) {
    return this.svc.listForCustomer(this.userId(req), {
      status: query.status as any,
      limit: query.limit ? Number(query.limit) : undefined,
      offset: query.offset ? Number(query.offset) : undefined,
    });
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  async getById(@Req() req: Request & { user?: { sub?: string } }, @Param('id') id: string) {
    return this.enrichOne(await this.svc.getByIdForCustomer(id, this.userId(req)));
  }

  @Post(':id/approve-quote')
  @UseGuards(JwtAuthGuard)
  async approveQuote(@Req() req: Request & { user?: { sub?: string } }, @Param('id') id: string) {
    return this.enrichOne(await this.svc.approveQuote(this.userId(req), id));
  }

  @Post(':id/reject-quote')
  @UseGuards(JwtAuthGuard)
  async rejectQuote(@Req() req: Request & { user?: { sub?: string } }, @Param('id') id: string) {
    return this.enrichOne(await this.svc.rejectQuote(this.userId(req), id));
  }

  @Post(':id/cancel')
  @UseGuards(JwtAuthGuard)
  async cancel(
    @Req() req: Request & { user?: { sub?: string } },
    @Param('id') id: string,
    @Body() dto?: { reason?: string },
  ) {
    return this.enrichOne(await this.svc.cancel(this.userId(req), id, dto?.reason));
  }

  @Post(':id/messages')
  @UseGuards(JwtAuthGuard)
  async addMessage(
    @Req() req: Request & { user?: { sub?: string; role?: string } },
    @Param('id') id: string,
    @Body() dto: MsgBody,
  ) {
    if (!dto.content) throw new BadRequestException('Message content is required');
    return this.svc.addMessage(id, {
      userId: this.userId(req),
      senderRole: (req.user?.role ?? 'CUSTOMER') as 'CUSTOMER' | 'GARAGE_OWNER' | 'ADMIN',
      content: dto.content,
      mediaUrls: dto.mediaUrls,
    });
  }

  @Get(':id/messages')
  @UseGuards(JwtAuthGuard)
  async listMessages(@Req() req: Request & { user?: any }, @Param('id') id: string) {
    return this.svc.listMessages(id, this.userId(req), req.user.role);
  }

  // ------------------------------------------------------------------ garage

  @Post(':id/accept')
  @UseGuards(JwtAuthGuard)
  @UseGuards(RolesGuard)
  @Roles('GARAGE_OWNER')
  async accept(@Param('id') id: string) {
    const request = await this.svc.getRequestById(id);
    return this.enrichOne(await this.svc.accept(request.garageId, id));
  }

  @Post(':id/send-quote')
  @UseGuards(JwtAuthGuard)
  @UseGuards(RolesGuard)
  @Roles('GARAGE_OWNER')
  async sendQuote(
    @Param('id') id: string,
    @Body() dto: { items: Array<{ description: string; qty?: number; unitPrice?: number }>; tax?: number; total?: number },
  ) {
    const request = await this.svc.getRequestById(id);
    return this.svc.sendQuote(request.garageId, id, dto);
  }

  @Post(':id/stages')
  @UseGuards(JwtAuthGuard)
  @UseGuards(RolesGuard)
  @Roles('GARAGE_OWNER')
  async markStage(@Param('id') id: string, @Body() dto: MarkStageDto) {
    const request = await this.svc.getRequestById(id);
    return this.enrichOne(await this.svc.markStage(request.garageId, id, dto));
  }

  @Post(':id/quotes/negotiate')
  @UseGuards(JwtAuthGuard)
  @UseGuards(RolesGuard)
  @Roles('GARAGE_OWNER')
  async negotiate(@Param('id') id: string, @Body() dto: { items: any[] }) {
    const [quote] = await this.db.db.select().from(quotesTable).where(eq(quotesTable.serviceRequestId, id)).limit(1);
    if (!quote) throw new NotFoundException('Quote not found');
    return this.svc.updateQuoteItems(quote.garageId, id, dto.items);
  }
}

