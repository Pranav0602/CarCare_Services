import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import { DatabaseService } from '../infra/database/database.service';
import { ServiceStatusGateway } from '../infra/sockets/service-status.gateway';
import { Quote, quotes } from '../infra/database/schema';
import { ServiceRequestsService } from '../service-requests/service-requests.service';
import type { QuoteItemDto } from '../service-requests/service-requests.service';

@Injectable()
export class QuotesService {
  constructor(
    private readonly db: DatabaseService,
    private readonly svc: ServiceRequestsService,
    private readonly gateway: ServiceStatusGateway,
  ) {}

  async getQuoteByRequest(requestId: string): Promise<Quote | null> {
    const rows = await this.db.db.select().from(quotes).where(eq(quotes.serviceRequestId, requestId)).orderBy(sql`${quotes.createdAt} DESC`);
    return rows[0] ?? null;
  }

  async listQuotes(requestId: string): Promise<Quote[]> {
    return this.db.db.select().from(quotes).where(eq(quotes.serviceRequestId, requestId)).orderBy(sql`${quotes.createdAt} ASC`);
  }

  async getQuotesForViewer(requestId: string, userId: string, role: 'CUSTOMER' | 'GARAGE_OWNER' | 'ADMIN') {
    const request = await this.svc.assertParticipant(requestId, role === 'CUSTOMER' ? userId : undefined);
    const quotesForRequest = await this.listQuotes(requestId);
    if (role === 'ADMIN') return quotesForRequest;
    // CUSTOMER can see their quotes; GARAGE_OWNER sees quotes for their garage
    return quotesForRequest.filter((q) => (role === 'CUSTOMER' ? true : q.garageId === request.garageId));
  }

  async updateQuote(garageId: string, quoteId: string, dto: { items?: QuoteItemDto[]; tax?: number; total?: number }): Promise<Quote> {
    const [quote] = await this.db.db.select().from(quotes).where(eq(quotes.id, quoteId)).limit(1);
    if (!quote) throw new NotFoundException('Quote not found');
    if (quote.garageId !== garageId) throw new BadRequestException('Quote does not belong to this garage');
    if (quote.status !== 'PENDING') throw new BadRequestException('Quote is not in PENDING state');

    const data: Partial<Quote> = { updatedAt: new Date() as any };
    if (dto.items) {
      data.items = dto.items.map((item) => ({
        description: item.description,
        qty: Math.max(1, Math.round(item.qty ?? 1)),
        unit_price: Number(item.unitPrice ?? 0),
      }));
    }
    if (dto.tax !== undefined) data.tax = String(dto.tax);
    if (dto.total !== undefined) data.total = String(dto.total);

    const [updated] = await this.db.db.update(quotes).set(data).where(eq(quotes.id, quoteId)).returning();
    const total = updated?.total ?? null;
    this.gateway.emitQuoteUpdated(quote.serviceRequestId, {
      requestId: quote.serviceRequestId,
      quoteId: quote.id,
      status: 'PENDING',
      total,
    });
    return updated as Quote;
  }
}
