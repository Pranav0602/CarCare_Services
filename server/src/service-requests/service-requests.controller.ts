import { BadRequestException, Body, Controller, Get, Headers, NotFoundException, Param, Post, Query, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { JwtAuthGuard } from '../common/guards/jwt.guard';
import { ServiceRequestsService, ServiceRequestWithGarage } from './service-requests.service';
import { CreateServiceRequestDto } from './dtos/service-request-dtos';
import { AddMessageRequestDto, CancelRequestDto, MarkStageRequestDto, NegotiateQuoteDto, ProposeQuoteDto, RejectQuoteDto, SendQuoteDto } from './dtos/quote-dtos';
import { DatabaseService } from '../infra/database/database.service';
import { garages as garagesTable, quotes as quotesTable, ServiceRequest } from '../infra/database/schema';
import { eq } from 'drizzle-orm';

type AuthedReq = Request & { user?: { sub?: string; role?: string } };

@Controller('service-requests')
export class ServiceRequestsController {
  constructor(private readonly svc: ServiceRequestsService, private readonly db: DatabaseService) {}

  private userId(req: AuthedReq): string {
    const id = req.user?.sub;
    if (!id) throw new UnauthorizedException('Unauthorized');
    return id;
  }

  private actor(req: AuthedReq) {
    return { userId: this.userId(req), role: req.user?.role };
  }

  private async enrichOne(request: ServiceRequest): Promise<ServiceRequestWithGarage> {
    const [garage] = await this.db.db.select().from(garagesTable).where(eq(garagesTable.id, request.garageId)).limit(1);
    return { ...request, garageName: garage?.name ?? '' } as ServiceRequestWithGarage;
  }

  // ------------------------------------------------------------------ garage list (before :id)

  @Get('garage')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('GARAGE_OWNER', 'ADMIN')
  async listForGarage(@Req() req: AuthedReq, @Query() query: Record<string, string>) {
    return this.svc.listForGarageOwner(this.userId(req), {
      garageId: query.garageId,
      status: query.status as never,
      serviceType: query.serviceType,
      dateFrom: query.dateFrom,
      dateTo: query.dateTo,
      search: query.search,
      limit: query.limit ? Number(query.limit) : undefined,
      offset: query.offset ? Number(query.offset) : undefined,
    });
  }

  @Get('garage/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('GARAGE_OWNER', 'ADMIN')
  async getGarageJob(@Req() req: AuthedReq, @Param('id') id: string) {
    return this.svc.getGarageJob(id, this.actor(req));
  }

  // ------------------------------------------------------------------ customer

  @Post()
  @UseGuards(JwtAuthGuard)
  async create(@Req() req: AuthedReq, @Body() dto: CreateServiceRequestDto, @Headers('idempotency-key') idempotencyKey?: string) {
    const request = await this.svc.create(this.userId(req), dto, { role: req.user?.role, idempotencyKey });
    return this.enrichOne(request);
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  async list(@Req() req: AuthedReq, @Query() query: { status?: string; limit?: string; offset?: string }) {
    return this.svc.listForCustomer(this.userId(req), {
      status: query.status as never,
      limit: query.limit ? Number(query.limit) : undefined,
      offset: query.offset ? Number(query.offset) : undefined,
    });
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  async getById(@Req() req: AuthedReq, @Param('id') id: string) {
    if (req.user?.role === 'GARAGE_OWNER' || req.user?.role === 'ADMIN') {
      const request = await this.svc.assertViewer(id, this.userId(req), req.user.role);
      return this.enrichOne(request);
    }
    return this.enrichOne(await this.svc.getByIdForCustomer(id, this.userId(req)));
  }

  @Get(':id/tracking-logs')
  @UseGuards(JwtAuthGuard)
  async trackingLogs(@Req() req: AuthedReq, @Param('id') id: string) {
    await this.svc.assertViewer(id, this.userId(req), req.user?.role ?? 'CUSTOMER');
    return this.svc.getTrackingLogs(id);
  }

  @Post(':id/approve-quote')
  @UseGuards(JwtAuthGuard)
  async approveQuote(@Req() req: AuthedReq, @Param('id') id: string, @Headers('idempotency-key') idempotencyKey?: string) {
    return this.enrichOne(await this.svc.approveQuote(this.userId(req), id, idempotencyKey));
  }

  @Post(':id/reject-quote')
  @UseGuards(JwtAuthGuard)
  async rejectQuote(@Req() req: AuthedReq, @Param('id') id: string, @Body() dto?: RejectQuoteDto, @Headers('idempotency-key') idempotencyKey?: string) {
    return this.enrichOne(await this.svc.rejectQuote(this.userId(req), id, dto?.reason, idempotencyKey));
  }

  /** Customer counter-proposal while the quote is PENDING (the garage revises in response). */
  @Post(':id/quotes/propose')
  @UseGuards(JwtAuthGuard)
  async proposeQuote(@Req() req: AuthedReq, @Param('id') id: string, @Body() dto: ProposeQuoteDto) {
    return this.svc.proposeQuoteByCustomer(this.userId(req), id, dto);
  }

  @Post(':id/cancel')
  @UseGuards(JwtAuthGuard)
  async cancel(@Req() req: AuthedReq, @Param('id') id: string, @Body() dto?: CancelRequestDto) {
    return this.enrichOne(await this.svc.cancel(this.userId(req), id, dto?.reason));
  }

  @Post(':id/messages')
  @UseGuards(JwtAuthGuard)
  async addMessage(@Req() req: AuthedReq, @Param('id') id: string, @Body() dto: AddMessageRequestDto) {
    return this.svc.addMessage(id, {
      userId: this.userId(req),
      senderRole: (req.user?.role ?? 'CUSTOMER') as 'CUSTOMER' | 'GARAGE_OWNER' | 'ADMIN',
      content: dto.content,
      mediaUrls: dto.mediaUrls,
    });
  }

  @Get(':id/messages')
  @UseGuards(JwtAuthGuard)
  async listMessages(@Req() req: AuthedReq, @Param('id') id: string) {
    return this.svc.listMessages(id, this.userId(req), (req.user?.role ?? 'CUSTOMER') as 'CUSTOMER' | 'GARAGE_OWNER' | 'ADMIN');
  }

  // ------------------------------------------------------------------ garage mutations

  @Post(':id/accept')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('GARAGE_OWNER', 'ADMIN')
  async accept(@Req() req: AuthedReq, @Param('id') id: string) {
    const request = await this.svc.getRequestById(id);
    return this.enrichOne(await this.svc.accept(request.garageId, id, this.actor(req)));
  }

  @Post(':id/send-quote')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('GARAGE_OWNER', 'ADMIN')
  async sendQuote(@Req() req: AuthedReq, @Param('id') id: string, @Body() dto: SendQuoteDto) {
    const request = await this.svc.getRequestById(id);
    return this.svc.sendQuote(request.garageId, id, dto, this.actor(req));
  }

  @Post(':id/stages')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('GARAGE_OWNER', 'ADMIN')
  async markStage(@Req() req: AuthedReq, @Param('id') id: string, @Body() dto: MarkStageRequestDto) {
    const request = await this.svc.getRequestById(id);
    return this.enrichOne(await this.svc.markStage(request.garageId, id, dto, this.actor(req)));
  }

  @Post(':id/quotes/negotiate')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('GARAGE_OWNER', 'ADMIN')
  async negotiate(@Req() req: AuthedReq, @Param('id') id: string, @Body() dto: NegotiateQuoteDto) {
    const [quote] = await this.db.db.select().from(quotesTable).where(eq(quotesTable.serviceRequestId, id)).limit(1);
    if (!quote) throw new NotFoundException('Quote not found');
    return this.svc.updateQuoteItems(quote.garageId, id, dto.items, { tax: dto.tax, notes: dto.notes, validUntil: dto.validUntil }, this.actor(req));
  }

  @Post(':id/garage-cancel')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('GARAGE_OWNER', 'ADMIN')
  async garageCancel(@Req() req: AuthedReq, @Param('id') id: string, @Body() dto: CancelRequestDto) {
    if (!dto?.reason?.trim()) throw new BadRequestException('A cancellation reason is required');
    const request = await this.svc.getRequestById(id);
    return this.enrichOne(await this.svc.garageCancel(request.garageId, id, dto.reason, this.actor(req)));
  }
}
