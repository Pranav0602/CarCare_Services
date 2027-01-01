import { Injectable, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import { DatabaseService } from '../infra/database/database.service';
import { ServiceStatusGateway } from '../infra/sockets/service-status.gateway';
import { PushNotificationService } from '../infra/queues/push-notification.service';
import { Quote, quotes, garages as garagesTable, serviceRequests } from '../infra/database/schema';
import { ServiceRequestsService, computeQuoteTotal } from '../service-requests/service-requests.service';
import type { QuoteItemDto } from '../service-requests/service-requests.service';

export interface QuoteActor {
  userId: string;
  role?: string;
}

@Injectable()
export class QuotesService {
  constructor(
    private readonly db: DatabaseService,
    private readonly svc: ServiceRequestsService,
    private readonly gateway: ServiceStatusGateway,
    private readonly push: PushNotificationService,
  ) {}

  async getQuoteByRequest(requestId: string): Promise<Quote | null> {
    const rows = await this.db.db.select().from(quotes).where(eq(quotes.serviceRequestId, requestId)).orderBy(sql`${quotes.createdAt} DESC`);
    return rows[0] ?? null;
  }

  async listQuotes(requestId: string): Promise<Quote[]> {
    return this.db.db.select().from(quotes).where(eq(quotes.serviceRequestId, requestId)).orderBy(sql`${quotes.createdAt} ASC`);
  }

  async getQuotesForViewer(requestId: string, userId: string, role: 'CUSTOMER' | 'GARAGE_OWNER' | 'ADMIN') {
    if (role === 'ADMIN') {
      await this.svc.getRequestById(requestId);
      return this.listQuotes(requestId);
    }
    if (role === 'CUSTOMER') {
      await this.svc.assertParticipant(requestId, userId);
      return this.listQuotes(requestId);
    }
    // GARAGE_OWNER: must own the request's garage.
    const request = await this.svc.getRequestById(requestId);
    const [garage] = await this.db.db.select({ ownerId: garagesTable.ownerId }).from(garagesTable).where(eq(garagesTable.id, request.garageId)).limit(1);
    if (!garage || garage.ownerId !== userId) throw new ForbiddenException('Not the garage owner of this service request');
    return this.listQuotes(requestId);
  }

  async updateQuote(quoteId: string, dto: { items?: QuoteItemDto[]; tax?: number; total?: number; notes?: string; validUntil?: string }, actor?: QuoteActor | string): Promise<Quote> {
    // Backward-compatible overload: actor may be a garageId string (legacy) or {userId, role}.
    const actorObj: QuoteActor | undefined = typeof actor === 'string' ? { userId: '', role: 'GARAGE_OWNER' } : actor;
    const legacyGarageId = typeof actor === 'string' ? actor : undefined;
    const [quote] = await this.db.db.select().from(quotes).where(eq(quotes.id, quoteId)).limit(1);
    if (!quote) throw new NotFoundException('Quote not found');
    if (legacyGarageId && quote.garageId !== legacyGarageId) throw new BadRequestException('Quote does not belong to this garage');
    if (actorObj && actorObj.role !== 'ADMIN' && actorObj.userId) {
      const [garage] = await this.db.db.select({ ownerId: garagesTable.ownerId }).from(garagesTable).where(eq(garagesTable.id, quote.garageId)).limit(1);
      if (!garage || garage.ownerId !== actorObj.userId) throw new ForbiddenException('Not the garage owner of this quote');
    }
    if (quote.status !== 'PENDING') throw new BadRequestException('Quote is not in PENDING state');
    const parentRequest = await this.svc.getRequestById(quote.serviceRequestId);
    if (parentRequest.status !== 'PENDING' && parentRequest.status !== 'QUOTED') {
      throw new BadRequestException('Quote can only be revised while the request is pending a quote decision');
    }

    const items = dto.items
      ? dto.items.map((item) => ({ description: item.description, qty: Math.max(1, Math.round(item.qty ?? 1)), unit_price: Number(item.unitPrice ?? 0) }))
      : (quote.items as Array<{ description: string; qty: number; unit_price: number }>);
    const tax = dto.tax !== undefined ? dto.tax : Number(quote.tax ?? 0);
    // Totals are always recomputed server-side — a client-supplied `total` is
    // never trusted (previously trusted when items/tax were absent).
    void dto.total;
    const total = computeQuoteTotal(items, tax);
    const validUntil = dto.validUntil ? new Date(dto.validUntil) : quote.validUntil ?? undefined;
    if (validUntil && Number.isNaN(new Date(validUntil).getTime())) throw new BadRequestException('validUntil must be a valid timestamp');

    const [updated] = await this.db.db
      .update(quotes)
      .set({
        items,
        tax: String(tax),
        total: String(total),
        notes: dto.notes ?? quote.notes ?? undefined,
        validUntil,
        revisionCount: (quote.revisionCount ?? 0) + 1,
        updatedAt: new Date(),
      })
      .where(eq(quotes.id, quoteId))
      .returning();

    const [request] = await this.db.db.select().from(serviceRequests).where(eq(serviceRequests.id, quote.serviceRequestId)).limit(1);
    const payload = { requestId: quote.serviceRequestId, quoteId: quote.id, status: 'PENDING' as const, total: updated?.total ?? total };
    if (request?.customerId) {
      this.gateway.emitQuoteUpdated(request.customerId, payload);
      await this.push.sendToUser(request.customerId, 'Quote updated', 'The garage revised your quote.').catch(() => undefined);
    }
    this.gateway.emitQuoteUpdatedToGarage(quote.garageId, payload);
    return updated as Quote;
  }
}
