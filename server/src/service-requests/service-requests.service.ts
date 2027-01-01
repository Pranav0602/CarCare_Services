import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, eq, sql } from 'drizzle-orm';
import { DatabaseService } from '../infra/database/database.service';
import { ServiceStatusGateway } from '../infra/sockets/service-status.gateway';
import { PushNotificationService } from '../infra/queues/push-notification.service';
import { QueueService } from '../infra/queues/queue.service';
import { AuditService } from '../common/audit/audit.service';
import { RedisService } from '../infra/redis/redis.service';
import {
  ServiceRequest,
  ServiceStatus,
  ServiceType,
  ServiceMessage,
  Quote,
  quotes,
  serviceMessages,
  serviceRequests,
  serviceTrackingLogs,
  customerAddresses,
  platformSettings,
  users as usersTable,
  vehicles as vehiclesTable,
  garages as garagesTable,
} from '../infra/database/schema';

export interface GarageActor {
  userId: string;
  role?: string;
}

export function computeQuoteTotal(items: Array<{ qty?: number; unit_price?: number; unitPrice?: number }>, tax?: number | string | null): number {
  const subtotal = (items ?? []).reduce((sum, i) => sum + Math.max(1, Math.round(i.qty ?? 1)) * Number(i.unit_price ?? i.unitPrice ?? 0), 0);
  return Math.round((subtotal + Number(tax ?? 0)) * 100) / 100;
}

export type Stage = 'REQUESTED' | 'QUOTED' | 'CHECKED_IN' | 'IN_PROGRESS' | 'READY' | 'COMPLETED' | 'CANCELLED';

export const STAGE_STATUS: Record<Stage, ServiceStatus> = {
  REQUESTED: 'PENDING',
  QUOTED: 'QUOTED',
  CHECKED_IN: 'ACCEPTED',
  IN_PROGRESS: 'IN_PROGRESS',
  READY: 'READY',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
};

/**
 * Allowed status transitions (single source of truth, enforced by garage
 * stage marks, accept, quote approval and admin overrides; the expiry worker
 * only ever moves PENDING/QUOTED -> CANCELLED, which is in the table).
 * Terminal states have no outgoing transitions.
 */
export const ALLOWED_TRANSITIONS: Record<ServiceStatus, ServiceStatus[]> = {
  PENDING: ['QUOTED', 'CANCELLED'],
  QUOTED: ['ACCEPTED', 'CANCELLED'],
  ACCEPTED: ['IN_PROGRESS', 'CANCELLED'],
  IN_PROGRESS: ['READY', 'CANCELLED'],
  READY: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
};

export function canTransition(from: ServiceStatus, to: ServiceStatus): boolean {
  return (ALLOWED_TRANSITIONS[from] ?? []).includes(to);
}

export function assertTransition(from: ServiceStatus, to: ServiceStatus): void {
  if (!canTransition(from, to)) {
    throw new BadRequestException(`Invalid status transition: ${from} -> ${to}`);
  }
}

export function isTerminalStatus(status: ServiceStatus): boolean {
  return !ALLOWED_TRANSITIONS[status]?.length;
}

export interface CreateServiceRequestDto {
  vehicleId: string;
  garageId: string;
  serviceType?: ServiceType;
  servicePackage?: string;
  notes?: string;
  issueImages?: string[];
  scheduleDate?: Date | string;
  addressId?: string;
  totalAmount?: number | string;
}

/** Garage fulfillment models. */
export type FulfillmentType = 'GARAGE_DROPOFF' | 'MOBILE_SERVICE';
export const DEFAULT_FULFILLMENT: FulfillmentType = 'GARAGE_DROPOFF';

/** Whether the selected fulfillment model requires a customer service address. */
export function fulfillmentRequiresCustomerAddress(fulfillmentType?: string | null): boolean {
  return fulfillmentType === 'MOBILE_SERVICE';
}

export interface QuoteItemDto {
  description: string;
  qty?: number;
  unitPrice?: number;
}

export interface MarkStageDto {
  stage: Stage;
  remarks?: string;
  mediaUrls?: string[];
}

export interface AddMessageDto {
  userId: string;
  content: string;
  mediaUrls?: string[];
  senderRole: 'CUSTOMER' | 'GARAGE_OWNER' | 'ADMIN';
}

export interface ServiceRequestWithGarage extends ServiceRequest {
  garageName: string;
}

function combineConditions(conditions: any[]): any {
  if (conditions.length === 0) return undefined;
  if (conditions.length === 1) return conditions[0];
  return and(...conditions);
}

@Injectable()
export class ServiceRequestsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly config: ConfigService,
    private readonly gateway: ServiceStatusGateway,
    private readonly push: PushNotificationService,
    private readonly queues: QueueService,
    // Optional so lightweight unit-test constructions (5-arg) keep working;
    // both are provided by global modules at runtime.
    @Optional() private readonly auditSvc?: AuditService,
    @Optional() private readonly redis?: RedisService,
  ) {}

  // ------------------------------------------------------------------ helpers

  async getRequestById(requestId: string): Promise<ServiceRequest> {
    const [row] = await this.db.db.select().from(serviceRequests).where(eq(serviceRequests.id, requestId)).limit(1);
    if (!row) throw new NotFoundException('Service request not found');
    return row as ServiceRequest;
  }

  /** @deprecated Kept for internal callers; delegates to the transition DSL. */
  private assertForward(from: ServiceStatus, to: ServiceStatus) {
    if (to === 'CANCELLED') return;
    assertTransition(from, to);
  }

  private async audit(actor: { userId: string; role?: string } | undefined, action: string, requestId: string, metadata?: Record<string, unknown>): Promise<void> {
    if (!this.auditSvc) return;
    await this.auditSvc.record({
      actorId: actor?.userId ?? null,
      actorRole: actor?.role ?? null,
      action,
      entityType: 'service_request',
      entityId: requestId,
      metadata: metadata ?? null,
    }).catch(() => undefined);
  }

  private async idemGet(key: string): Promise<string | null> {
    if (!this.redis || !key) return null;
    try {
      return await this.redis.get(key);
    } catch {
      return null;
    }
  }

  private async idemSet(key: string, value: string): Promise<void> {
    if (!this.redis || !key) return;
    try {
      await this.redis.setEx(key, value, 86400);
    } catch {
      /* fail-open: idempotency is best-effort */
    }
  }

  /** Expiry window: platform_settings (admin-editable) wins, env is the fallback. */
  async resolveExpiryMinutes(dbHandle?: any): Promise<number> {
    const handle = dbHandle ?? this.db.db;
    try {
      const [row] = await handle.select().from(platformSettings).where(eq(platformSettings.key, 'request_expiry_minutes')).limit(1);
      const fromDb = Number(row?.value);
      if (Number.isFinite(fromDb) && fromDb > 0) return fromDb;
    } catch {
      /* settings table unavailable — fall through to env */
    }
    return Math.max(1, Number(this.config.get('SERVICE_REQUEST_EXPIRY_MINUTES', '30')) || 30);
  }

  async assertParticipant(requestId: string, customerId?: string, garageId?: string): Promise<ServiceRequest> {
    const request = await this.getRequestById(requestId);
    if (customerId && request.customerId !== customerId) {
      throw new ForbiddenException('Not the customer of this service request');
    }
    if (garageId && request.garageId !== garageId) {
      throw new ForbiddenException('Not the garage of this service request');
    }
    return request;
  }

  async addTrackingLog(
    requestId: string,
    stage: Stage,
    options?: { remarks?: string; mediaUrls?: string[]; metadata?: Record<string, unknown>; actor?: { userId: string; role?: string } },
    tx?: any,
  ): Promise<void> {
    const handle = tx ?? this.db.db;
    await handle.insert(serviceTrackingLogs).values({
      serviceRequestId: requestId,
      stageName: stage,
      remarks: options?.remarks?.trim() || undefined,
      mediaUrls: options?.mediaUrls?.length ? options.mediaUrls : undefined,
      actorId: options?.actor?.userId ?? null,
      actorRole: options?.actor?.role ?? null,
    });
  }

  async getGarageOwnerId(garageId: string): Promise<string | undefined> {
    const [garage] = await this.db.db.select().from(garagesTable).where(eq(garagesTable.id, garageId)).limit(1);
    return garage?.ownerId ?? undefined;
  }

  private async garageOwnerId(garageId: string): Promise<string | undefined> {
    return this.getGarageOwnerId(garageId);
  }

  /** When an actor is supplied, GARAGE_OWNER must own the request's garage (ADMIN bypasses). */
  async assertGarageActor(request: ServiceRequest, actor?: GarageActor): Promise<void> {
    if (!actor) return;
    if (actor.role === 'ADMIN') return;
    const ownerId = await this.garageOwnerId(request.garageId);
    if (!ownerId || ownerId !== actor.userId) throw new ForbiddenException('Not the garage owner of this service request');
  }

  async pushToGarageOwner(garageId: string, title: string, body: string, data?: Record<string, unknown>): Promise<void> {
    const ownerId = await this.garageOwnerId(garageId);
    if (ownerId) await this.push.sendToUser(ownerId, title, body, data).catch(() => undefined);
  }

  // ------------------------------------------------------------------ create

  async create(customerId: string, dto: CreateServiceRequestDto, opts?: { role?: string; idempotencyKey?: string }): Promise<ServiceRequest> {
    // Idempotent replay: same key + user returns the original request.
    const idemKey = opts?.idempotencyKey ? `idem:create:${customerId}:${opts.idempotencyKey}` : '';
    if (idemKey) {
      const cached = await this.idemGet(idemKey);
      if (cached) {
        const [row] = await this.db.db.select().from(serviceRequests).where(eq(serviceRequests.id, cached)).limit(1);
        if (row) return row as ServiceRequest;
      }
    }
    // Only customers create bookings (admins act via admin endpoints).
    if (opts?.role && opts.role !== 'CUSTOMER') {
      throw new ForbiddenException('Only customers can create service requests');
    }
    const [vehicle] = await this.db.db.select().from(vehiclesTable).where(eq(vehiclesTable.id, dto.vehicleId)).limit(1);
    if (!vehicle || vehicle.userId !== customerId) {
      throw new BadRequestException('Vehicle not found for this user');
    }
    const [garage] = await this.db.db.select().from(garagesTable).where(eq(garagesTable.id, dto.garageId)).limit(1);
    if (!garage) throw new BadRequestException('Garage not found');
    // Bookings only to approved, verified garages that are accepting orders.
    // (Discovery hides unverified garages, but direct-ID booking must fail too.)
    if (garage.verificationStatus !== 'APPROVED' || !garage.isVerified || !garage.isAcceptingOrders) {
      throw new BadRequestException('This garage is not accepting service requests');
    }

    // Validate schedule: must be a real timestamp.
    let scheduleDate: Date | undefined;
    if (dto.scheduleDate !== undefined && dto.scheduleDate !== null && `${dto.scheduleDate}` !== '') {
      const parsed = dto.scheduleDate instanceof Date ? dto.scheduleDate : new Date(dto.scheduleDate);
      if (Number.isNaN(parsed.getTime())) throw new BadRequestException('scheduleDate must be a valid timestamp');
      scheduleDate = parsed;
    }

    // Custom diagnostic requires a useful issue description.
    const serviceType = dto.serviceType ?? 'PACKAGE';
    const notes = dto.notes?.trim() || undefined;
    if (serviceType === 'CUSTOM_DIAGNOSTIC' && (!notes || notes.length < 10)) {
      throw new BadRequestException('Custom diagnostic requests require a description of the issue (at least 10 characters)');
    }
    if (serviceType === 'PACKAGE' && !dto.servicePackage?.trim()) {
      throw new BadRequestException('servicePackage is required for package requests');
    }

    // Fulfillment: customer service address only for MOBILE_SERVICE.
    let addressId: string | undefined;
    if (fulfillmentRequiresCustomerAddress(garage.fulfillmentType)) {
      if (!dto.addressId) throw new BadRequestException('A saved service address is required for this garage');
      const [address] = await this.db.db
        .select()
        .from(customerAddresses)
        .where(and(eq(customerAddresses.id, dto.addressId), eq(customerAddresses.customerId, customerId)))
        .limit(1);
      if (!address) throw new BadRequestException('Service address not found for this user');
      addressId = address.id;
    } else if (dto.addressId) {
      // Garage drop-off doesn't need a customer address; ignore a stray id but verify ownership if provided.
      const [address] = await this.db.db
        .select()
        .from(customerAddresses)
        .where(and(eq(customerAddresses.id, dto.addressId), eq(customerAddresses.customerId, customerId)))
        .limit(1);
      addressId = address?.id;
    }

    const request = await this.db.db.transaction(async (tx) => {
      const [created] = await tx
        .insert(serviceRequests)
        .values({
          customerId,
          garageId: dto.garageId,
          vehicleId: dto.vehicleId,
          status: 'PENDING',
          serviceType,
          servicePackage: dto.servicePackage?.trim() || undefined,
          notes,
          issueImages: dto.issueImages?.length ? dto.issueImages : undefined,
          scheduleDate,
          addressId,
          totalAmount: dto.totalAmount !== undefined ? String(dto.totalAmount) : undefined,
        })
        .returning();
      if (!created) throw new BadRequestException('Failed to create service request');
      await this.addTrackingLog(created.id, 'REQUESTED', {
        remarks: created.servicePackage ?? created.notes ?? undefined,
        actor: { userId: customerId, role: 'CUSTOMER' },
      }, tx);
      return created as ServiceRequest;
    });

    if (idemKey) await this.idemSet(idemKey, request.id);
    await this.audit({ userId: customerId, role: 'CUSTOMER' }, 'request.create', request.id, { garageId: dto.garageId, serviceType });

    this.gateway.emitServiceStatus(customerId, { requestId: request.id, status: 'PENDING', stage: 'REQUESTED' });
    this.gateway.emitGarageStatus(dto.garageId, { requestId: request.id, status: 'PENDING', stage: 'REQUESTED', garageId: dto.garageId });
    await this.push.sendToUser(customerId, 'Service request received', `We received your request with ${garage.name}.`);
    await this.pushToGarageOwner(dto.garageId, 'New service request', `New ${serviceType === 'PACKAGE' ? (dto.servicePackage ?? 'package') : 'diagnostic'} request from a customer.`, { requestId: request.id });

    const expiryMinutes = await this.resolveExpiryMinutes();
    await this.queues.enqueueServiceRequestExpiry(request.id, expiryMinutes);
    return request;
  }

  // ------------------------------------------------------------------ garage

  async accept(garageId: string, requestId: string, actor?: GarageActor): Promise<ServiceRequest> {
    const request = await this.assertParticipant(requestId, undefined, garageId);
    await this.assertGarageActor(request, actor);
    if (request.status !== 'PENDING') throw new BadRequestException('Service request is not in PENDING state');
    assertTransition(request.status, 'QUOTED');

    await this.db.db.transaction(async (tx) => {
      await tx.update(serviceRequests)
        .set({ status: 'QUOTED', acceptedAt: new Date() })
        .where(and(eq(serviceRequests.id, requestId), eq(serviceRequests.status, 'PENDING')));
      await this.addTrackingLog(requestId, 'QUOTED', { remarks: 'Request accepted by garage', actor }, tx);
    });
    await this.audit(actor, 'request.accept', requestId, { garageId });

    this.gateway.emitServiceStatus(request.customerId, { requestId, status: 'QUOTED', stage: 'QUOTED', garageId });
    this.gateway.emitGarageStatus(garageId, { requestId, status: 'QUOTED', stage: 'QUOTED' });
    await this.push.sendToUser(request.customerId, 'Request accepted', 'The garage accepted your request and is preparing a quote.').catch(() => undefined);
    return this.getRequestById(requestId);
  }

  async sendQuote(garageId: string, requestId: string, dto: { items: QuoteItemDto[]; tax?: number; total?: number; notes?: string; validUntil?: string }, actor?: GarageActor): Promise<Quote> {
    const request = await this.assertParticipant(requestId, undefined, garageId);
    await this.assertGarageActor(request, actor);
    if (request.status !== 'QUOTED' && request.status !== 'PENDING') throw new BadRequestException('Service request is not in QUOTED state');
    if (!dto.items?.length) throw new BadRequestException('Quote requires at least one item');

    const normalized = dto.items.map((item) => ({
      description: item.description,
      qty: Math.max(1, Math.round(item.qty ?? 1)),
      unit_price: Number(item.unitPrice ?? 0),
    }));
    const tax = dto.tax ?? 0;
    const total = computeQuoteTotal(normalized, tax);
    const validUntil = dto.validUntil ? new Date(dto.validUntil) : undefined;
    if (validUntil && Number.isNaN(validUntil.getTime())) throw new BadRequestException('validUntil must be a valid timestamp');

    const quote = await this.db.db.transaction(async (tx) => {
      const [existing] = await tx.select().from(quotes).where(eq(quotes.serviceRequestId, requestId)).limit(1);
      let row: Quote;
      if (existing) {
        if (existing.status !== 'PENDING') throw new BadRequestException('Quote is not in PENDING state');
        const [updated] = await tx.update(quotes).set({ items: normalized, tax: String(tax), total: String(total), notes: dto.notes, validUntil, revisionCount: (existing.revisionCount ?? 0) + 1, updatedAt: new Date() }).where(and(eq(quotes.id, existing.id), eq(quotes.status, 'PENDING'))).returning();
        if (!updated) throw new BadRequestException('Quote is not in PENDING state');
        row = updated as Quote;
      } else {
        const [created] = await tx
          .insert(quotes)
          .values({ serviceRequestId: requestId, garageId, items: normalized, tax: String(tax), total: String(total), status: 'PENDING', notes: dto.notes, validUntil })
          .returning();
        if (!created) throw new BadRequestException('Failed to create quote');
        row = created as Quote;
      }
      // Sending a quote from PENDING implies acceptance: move to QUOTED in the
      // same transaction so a later approval can never strand the request.
      if (request.status === 'PENDING') {
        assertTransition('PENDING', 'QUOTED');
        await tx.update(serviceRequests)
          .set({ status: 'QUOTED', acceptedAt: new Date() })
          .where(and(eq(serviceRequests.id, requestId), eq(serviceRequests.status, 'PENDING')));
        await this.addTrackingLog(requestId, 'QUOTED', { remarks: 'Quote submitted by garage', actor }, tx);
      }
      return row;
    });
    await this.audit(actor, 'quote.send', requestId, { quoteId: quote.id, total: quote.total });

    this.gateway.emitQuoteSubmitted(request.customerId, { requestId, quoteId: quote.id, garageId, total: quote.total ?? total, status: 'PENDING' });
    if (request.status === 'PENDING') {
      this.gateway.emitServiceStatus(request.customerId, { requestId, status: 'QUOTED', stage: 'QUOTED', garageId });
      this.gateway.emitGarageStatus(garageId, { requestId, status: 'QUOTED', stage: 'QUOTED' });
    }
    await this.push.sendToUser(request.customerId, 'New quote', 'Garage sent you an itemized estimate. Review it now.').catch(() => undefined);
    return quote;
  }

  async updateQuoteItems(garageId: string, requestId: string, items: QuoteItemDto[], opts?: { tax?: number; total?: number; notes?: string; validUntil?: string }, actor?: GarageActor): Promise<Quote> {
    const request = await this.assertParticipant(requestId, undefined, garageId);
    await this.assertGarageActor(request, actor);
    if (request.status !== 'PENDING' && request.status !== 'QUOTED') {
      throw new BadRequestException('Quote can only be revised while the request is pending a quote decision');
    }
    const [quote] = await this.db.db.select().from(quotes).where(eq(quotes.serviceRequestId, requestId)).limit(1);
    if (!quote) throw new NotFoundException('Quote not found');
    if (quote.status !== 'PENDING') throw new BadRequestException('Quote is not in PENDING state');

    const normalized = items.map((item) => ({
      description: item.description,
      qty: Math.max(1, Math.round(item.qty ?? 1)),
      unit_price: Number(item.unitPrice ?? 0),
    }));
    const tax = opts?.tax !== undefined ? opts.tax : Number(quote.tax ?? 0);
    const total = computeQuoteTotal(normalized, tax);
    const validUntil = opts?.validUntil ? new Date(opts.validUntil) : quote.validUntil ?? undefined;
    const updated = await this.db.db.transaction(async (tx) => {
      const [row] = await tx
        .update(quotes)
        .set({ items: normalized, tax: String(tax), total: String(total), notes: opts?.notes ?? quote.notes ?? undefined, validUntil, revisionCount: (quote.revisionCount ?? 0) + 1, updatedAt: new Date() })
        .where(and(eq(quotes.id, quote.id), eq(quotes.status, 'PENDING')))
        .returning();
      if (!row) throw new BadRequestException('Quote is not in PENDING state');
      return row as Quote;
    });
    await this.audit(actor, 'quote.revise', requestId, { quoteId: quote.id, total: updated.total });

    const payload = { requestId, quoteId: quote.id, status: 'PENDING' as const, total: updated.total };
    this.gateway.emitQuoteUpdated(request.customerId, payload);
    this.gateway.emitQuoteUpdatedToGarage(garageId, payload);
    await this.push.sendToUser(request.customerId, 'Quote updated', 'The garage revised your quote. Review the new total.').catch(() => undefined);
    return updated;
  }

  /**
   * Customer counter-proposal while the quote is PENDING. Items are optional:
   * a notes-only proposal keeps the garage's items and asks for a revision.
   * The quote stays PENDING with revisionCount bumped; the garage responds by
   * revising (updateQuoteItems / PATCH /quotes/:id).
   */
  async proposeQuoteByCustomer(customerId: string, requestId: string, dto: { items?: QuoteItemDto[]; notes?: string }): Promise<Quote> {
    const request = await this.assertParticipant(requestId, customerId);
    if (request.status !== 'PENDING' && request.status !== 'QUOTED') {
      throw new BadRequestException('Quote can no longer be changed for this request');
    }
    if (!dto.items?.length && !dto.notes?.trim()) {
      throw new BadRequestException('Provide items or notes describing the change you want');
    }
    const [quote] = await this.db.db.select().from(quotes).where(eq(quotes.serviceRequestId, requestId)).limit(1);
    if (!quote) throw new NotFoundException('Quote not found');
    if (quote.status !== 'PENDING') throw new BadRequestException('Quote is not in PENDING state');
    if (quote.validUntil && new Date(quote.validUntil).getTime() < Date.now()) {
      throw new BadRequestException('Quote has expired');
    }

    const actor = { userId: customerId, role: 'CUSTOMER' };
    const updated = await this.db.db.transaction(async (tx) => {
      const existingItems = (quote.items as Array<{ description: string; qty: number; unit_price: number }>) ?? [];
      const items = dto.items?.length
        ? dto.items.map((item) => ({ description: item.description, qty: Math.max(1, Math.round(item.qty ?? 1)), unit_price: Number(item.unitPrice ?? 0) }))
        : existingItems;
      const tax = Number(quote.tax ?? 0);
      const total = computeQuoteTotal(items, tax);
      const customerNote = dto.notes?.trim() ? `Customer requested changes: ${dto.notes.trim()}` : null;
      const notes = [quote.notes ?? null, customerNote].filter(Boolean).join('\n') || undefined;
      const [row] = await tx
        .update(quotes)
        .set({ items, total: String(total), notes, revisionCount: (quote.revisionCount ?? 0) + 1, updatedAt: new Date() })
        .where(and(eq(quotes.id, quote.id), eq(quotes.status, 'PENDING')))
        .returning();
      if (!row) throw new BadRequestException('Quote is not in PENDING state');
      return row as Quote;
    });
    await this.audit(actor, 'quote.propose', requestId, { quoteId: quote.id, total: updated.total, hasItems: !!dto.items?.length });

    const payload = { requestId, quoteId: quote.id, status: 'PENDING' as const, total: updated.total };
    this.gateway.emitQuoteUpdated(request.customerId, payload);
    this.gateway.emitQuoteUpdatedToGarage(request.garageId, payload);
    await this.pushToGarageOwner(request.garageId, 'Quote change requested', dto.notes?.trim() || 'The customer proposed changes to your quote.', { requestId });
    return updated;
  }

  async markStage(garageId: string, requestId: string, dto: MarkStageDto, actor?: GarageActor): Promise<ServiceRequest> {
    const request = await this.assertParticipant(requestId, undefined, garageId);
    await this.assertGarageActor(request, actor);
    if (dto.stage === 'REQUESTED' || dto.stage === 'CHECKED_IN' || dto.stage === 'CANCELLED') {
      throw new BadRequestException(`Stage '${dto.stage}' is not allowed here`);
    }
    const toStatus = STAGE_STATUS[dto.stage];
    // Strict transition table: no skipping, no same-state re-marks, no
    // resurrection of terminal requests.
    assertTransition(request.status, toStatus);

    if (toStatus === 'COMPLETED' && !dto.mediaUrls?.length) {
      throw new BadRequestException('Proof photos are required to mark a job completed');
    }
    if (toStatus === 'IN_PROGRESS' || toStatus === 'READY' || toStatus === 'COMPLETED') {
      const [quote] = await this.db.db.select().from(quotes).where(eq(quotes.serviceRequestId, requestId)).limit(1);
      if (!quote || quote.status !== 'APPROVED') {
        throw new BadRequestException('An approved quote is required before work can start');
      }
    }

    await this.db.db.transaction(async (tx) => {
      const patch: Partial<ServiceRequest> = { status: toStatus };
      if (toStatus === 'COMPLETED') {
        patch.completedAt = new Date();
        const [quote] = await tx.select().from(quotes).where(eq(quotes.serviceRequestId, requestId)).limit(1);
        const amount = quote?.total ? Number(quote.total) : Number(request.totalAmount ?? 0);
        if (amount > 0) {
          patch.totalAmount = String(amount);
          const [garage] = await tx.select().from(garagesTable).where(eq(garagesTable.id, garageId)).limit(1);
          const rate = Number(garage?.commissionRate ?? 10);
          patch.commissionAmount = String(Math.round(amount * (rate / 100) * 100) / 100);
        }
      }
      const [updated] = await tx.update(serviceRequests)
        .set(patch)
        .where(and(eq(serviceRequests.id, requestId), eq(serviceRequests.status, request.status)))
        .returning();
      if (!updated) throw new BadRequestException('Service request status changed concurrently — please retry');
      await this.addTrackingLog(requestId, dto.stage, { remarks: dto.remarks, mediaUrls: dto.mediaUrls, actor }, tx);
    });
    await this.audit(actor, 'request.stage', requestId, { to: toStatus, stage: dto.stage });

    this.gateway.emitServiceStatus(request.customerId, { requestId, status: toStatus, stage: dto.stage, garageId });
    this.gateway.emitGarageStatus(garageId, { requestId, status: toStatus, stage: dto.stage });
    await this.push.sendToUser(request.customerId, `Status: ${toStatus}`, dto.remarks?.trim() || `Your service is now ${toStatus}.`).catch(() => undefined);
    return this.getRequestById(requestId);
  }

  async garageCancel(garageId: string, requestId: string, reason?: string, actor?: GarageActor): Promise<ServiceRequest> {
    const request = await this.assertParticipant(requestId, undefined, garageId);
    await this.assertGarageActor(request, actor);
    if (request.status === 'COMPLETED' || request.status === 'CANCELLED') {
      throw new BadRequestException('Cannot cancel a completed service request');
    }
    const cleanReason = reason?.trim();
    if (!cleanReason) throw new BadRequestException('A cancellation reason is required');
    await this.db.db.transaction(async (tx) => {
      await tx.update(serviceRequests)
        .set({ status: 'CANCELLED', cancelledByRole: actor?.role === 'ADMIN' ? 'ADMIN' : 'GARAGE_OWNER', cancellationReason: cleanReason })
        .where(and(eq(serviceRequests.id, requestId), sql`${serviceRequests.status} NOT IN ('COMPLETED', 'CANCELLED')`));
      await this.addTrackingLog(requestId, 'CANCELLED', { remarks: `Cancelled by garage: ${cleanReason}`, actor }, tx);
    });
    await this.audit(actor, 'request.garage_cancel', requestId, { reason: cleanReason });
    this.gateway.emitServiceStatus(request.customerId, { requestId, status: 'CANCELLED', stage: 'CANCELLED', garageId });
    this.gateway.emitGarageStatus(garageId, { requestId, status: 'CANCELLED', stage: 'CANCELLED' });
    await this.push.sendToUser(request.customerId, 'Booking cancelled by garage', cleanReason).catch(() => undefined);
    return this.getRequestById(requestId);
  }

  // ------------------------------------------------------------------ customer

  async approveQuote(customerId: string, requestId: string, idempotencyKey?: string): Promise<ServiceRequest> {
    const actor = { userId: customerId, role: 'CUSTOMER' };
    const idemKey = idempotencyKey ? `idem:approve:${customerId}:${idempotencyKey}` : '';
    if (idemKey && (await this.idemGet(idemKey))) return this.getRequestById(requestId);

    const request = await this.assertParticipant(requestId, customerId);
    const [quote] = await this.db.db.select().from(quotes).where(eq(quotes.serviceRequestId, requestId)).limit(1);
    if (!quote) throw new NotFoundException('Quote not found');
    if (quote.status === 'REJECTED') throw new BadRequestException('Quote was rejected');
    // Idempotent re-approval: already approved + accepted is a no-op success.
    if (quote.status === 'APPROVED' && request.status === 'ACCEPTED') return request;
    if (quote.status !== 'PENDING') throw new BadRequestException('Quote is no longer pending');
    if (quote.validUntil && new Date(quote.validUntil).getTime() < Date.now()) {
      throw new BadRequestException('Quote has expired');
    }
    if (request.status !== 'QUOTED' && request.status !== 'PENDING') {
      throw new BadRequestException('Request is not awaiting quote approval');
    }

    await this.db.db.transaction(async (tx) => {
      const [updatedQuote] = await tx.update(quotes)
        .set({ status: 'APPROVED' })
        .where(and(eq(quotes.id, quote.id), eq(quotes.status, 'PENDING')))
        .returning();
      if (!updatedQuote) throw new BadRequestException('Quote is no longer pending');
      // QUOTED (and legacy PENDING-with-quote) both land in ACCEPTED — approval
      // can never strand the request in PENDING with an approved quote.
      await tx.update(serviceRequests)
        .set({ status: 'ACCEPTED' })
        .where(and(eq(serviceRequests.id, requestId), eq(serviceRequests.status, request.status)));
      await this.addTrackingLog(requestId, 'CHECKED_IN', {
        remarks: 'Customer approved quote; vehicle checked in',
        actor,
      }, tx);
    });
    if (idemKey) await this.idemSet(idemKey, requestId);
    await this.audit(actor, 'quote.approve', requestId, { quoteId: quote.id, total: quote.total });

    const updated = await this.getRequestById(requestId);
    this.gateway.emitServiceStatus(customerId, { requestId, status: 'ACCEPTED', stage: 'CHECKED_IN', garageId: request.garageId });
    this.gateway.emitGarageStatus(request.garageId, { requestId, status: 'ACCEPTED', stage: 'CHECKED_IN' });
    await this.pushToGarageOwner(request.garageId, 'Quote approved', 'The customer approved your quote. You can check in the vehicle.', { requestId });
    return updated;
  }

  async rejectQuote(customerId: string, requestId: string, reason?: string, idempotencyKey?: string): Promise<ServiceRequest> {
    const actor = { userId: customerId, role: 'CUSTOMER' };
    const idemKey = idempotencyKey ? `idem:reject:${customerId}:${idempotencyKey}` : '';
    if (idemKey && (await this.idemGet(idemKey))) return this.getRequestById(requestId);

    const request = await this.assertParticipant(requestId, customerId);
    const [quote] = await this.db.db.select().from(quotes).where(eq(quotes.serviceRequestId, requestId)).limit(1);
    if (!quote) throw new NotFoundException('Quote not found');
    if (quote.status !== 'PENDING') throw new BadRequestException('Quote is no longer pending');
    const cleanReason = reason?.trim() || undefined;

    await this.db.db.transaction(async (tx) => {
      await tx.update(quotes)
        .set({ status: 'REJECTED' })
        .where(and(eq(quotes.id, quote.id), eq(quotes.status, 'PENDING')));
      await tx.update(serviceRequests)
        .set({ status: 'CANCELLED', cancelledByRole: 'CUSTOMER', cancellationReason: cleanReason })
        .where(and(eq(serviceRequests.id, requestId), sql`${serviceRequests.status} IN ('PENDING', 'QUOTED')`));
      await this.addTrackingLog(requestId, 'CANCELLED', {
        remarks: cleanReason ? `Customer rejected the quote: ${cleanReason}` : 'Customer rejected the quote',
        actor,
      }, tx);
    });
    if (idemKey) await this.idemSet(idemKey, requestId);
    await this.audit(actor, 'quote.reject', requestId, { quoteId: quote.id, reason: cleanReason ?? null });

    this.gateway.emitServiceStatus(customerId, { requestId, status: 'CANCELLED', stage: 'CANCELLED', garageId: request.garageId });
    this.gateway.emitGarageStatus(request.garageId, { requestId, status: 'CANCELLED', stage: 'CANCELLED' });
    await this.pushToGarageOwner(request.garageId, 'Quote rejected', cleanReason ? `The customer rejected your quote: ${cleanReason}` : 'The customer rejected your quote.', { requestId });
    return this.getRequestById(requestId);
  }

  async cancel(customerId: string, requestId: string, reason?: string): Promise<ServiceRequest> {
    const request = await this.assertParticipant(requestId, customerId);
    if (request.status === 'COMPLETED' || request.status === 'CANCELLED') {
      throw new BadRequestException('Cannot cancel a completed service request');
    }
    const cleanReason = reason?.trim() || undefined;
    const actor = { userId: customerId, role: 'CUSTOMER' };
    await this.db.db.transaction(async (tx) => {
      await tx.update(serviceRequests)
        .set({ status: 'CANCELLED', cancelledByRole: 'CUSTOMER', cancellationReason: cleanReason })
        .where(and(eq(serviceRequests.id, requestId), sql`${serviceRequests.status} NOT IN ('COMPLETED', 'CANCELLED')`));
      await this.addTrackingLog(requestId, 'CANCELLED', { remarks: cleanReason, actor }, tx);
    });
    await this.audit(actor, 'request.cancel', requestId, { reason: cleanReason ?? null });
    this.gateway.emitServiceStatus(customerId, { requestId, status: 'CANCELLED', stage: 'CANCELLED', garageId: request.garageId });
    this.gateway.emitGarageStatus(request.garageId, { requestId, status: 'CANCELLED', stage: 'CANCELLED' });
    await this.pushToGarageOwner(request.garageId, 'Booking cancelled', reason?.trim() || 'The customer cancelled this booking.');
    return this.getRequestById(requestId);
  }

  // ------------------------------------------------------------------ reads

  async getByIdForCustomer(requestId: string, customerId: string): Promise<ServiceRequest> {
    return this.assertParticipant(requestId, customerId);
  }

  async getByIdForGarage(requestId: string, garageId: string): Promise<ServiceRequest> {
    return this.assertParticipant(requestId, undefined, garageId);
  }

  async listForCustomer(
    customerId: string,
    filters?: { status?: ServiceStatus; limit?: number; offset?: number },
  ): Promise<ServiceRequestWithGarage[]> {
    const limit = Math.max(1, Math.min(100, filters?.limit ?? 50));
    const offset = Math.max(0, filters?.offset ?? 0);
    const conditions: any[] = [eq(serviceRequests.customerId, customerId)];
    if (filters?.status) conditions.push(eq(serviceRequests.status, filters.status));
    return this.db.db
      .select({
        id: serviceRequests.id,
        customerId: serviceRequests.customerId,
        garageId: serviceRequests.garageId,
        vehicleId: serviceRequests.vehicleId,
        status: serviceRequests.status,
        serviceType: serviceRequests.serviceType,
        servicePackage: serviceRequests.servicePackage,
        notes: serviceRequests.notes,
        issueImages: serviceRequests.issueImages,
        scheduleDate: serviceRequests.scheduleDate,
        addressId: serviceRequests.addressId,
        totalAmount: serviceRequests.totalAmount,
        cancelledByRole: serviceRequests.cancelledByRole,
        cancellationReason: serviceRequests.cancellationReason,
        acceptedAt: serviceRequests.acceptedAt,
        completedAt: serviceRequests.completedAt,
        assignedGarageNotes: serviceRequests.assignedGarageNotes,
        commissionAmount: serviceRequests.commissionAmount,
        payoutStatus: serviceRequests.payoutStatus,
        createdAt: serviceRequests.createdAt,
        updatedAt: serviceRequests.updatedAt,
        garageName: garagesTable.name,
      })
      .from(serviceRequests)
      .innerJoin(garagesTable, eq(serviceRequests.garageId, garagesTable.id))
      .where(combineConditions(conditions))
      .orderBy(sql`${serviceRequests.createdAt} DESC`)
      .limit(limit)
      .offset(offset);
  }

  // ------------------------------------------------------------------ chat

  async addMessage(
    requestId: string,
    dto: { userId: string; senderRole: 'CUSTOMER' | 'GARAGE_OWNER' | 'ADMIN'; content: string; mediaUrls?: string[] },
  ): Promise<ServiceMessage> {
    const request = await this.getRequestById(requestId);
    const ownerId = await this.garageOwnerId(request.garageId);
    const isParticipant =
      dto.senderRole === 'CUSTOMER'
        ? dto.userId === request.customerId
        : dto.senderRole === 'GARAGE_OWNER'
          ? ownerId === dto.userId
          : true;
    if (!isParticipant) throw new ForbiddenException('Not a participant of this service request');

    const [message] = await this.db.db
      .insert(serviceMessages)
      .values({
        serviceRequestId: requestId,
        senderId: dto.userId,
        senderRole: dto.senderRole,
        content: dto.content,
        mediaUrls: dto.mediaUrls?.length ? dto.mediaUrls : undefined,
        isRead: false,
      })
      .returning();
    if (!message) throw new BadRequestException('Failed to add message');
    const msg = message as ServiceMessage;
    const payload = { requestId, message: msg };
    if (dto.senderRole === 'CUSTOMER') {
      this.gateway.emitMessageNew(this.gateway.getGarageRoom(request.garageId), payload);
      await this.pushToGarageOwner(request.garageId, 'New message', dto.content.slice(0, 120), { requestId });
    } else if (dto.senderRole === 'GARAGE_OWNER') {
      this.gateway.emitMessageNew(this.gateway.getCustomerRoom(request.customerId), payload);
      await this.push.sendToUser(request.customerId, 'New message from garage', dto.content.slice(0, 120), { requestId }).catch(() => undefined);
    } else {
      this.gateway.emitMessageNew(this.gateway.getCustomerRoom(request.customerId), payload);
      this.gateway.emitMessageNew(this.gateway.getGarageRoom(request.garageId), payload);
    }
    return msg;
  }

  // ------------------------------------------------------------------ garage reads

  async listForGarageOwner(ownerId: string, filters?: { garageId?: string; status?: ServiceStatus; serviceType?: string; dateFrom?: string; dateTo?: string; search?: string; limit?: number; offset?: number }) {
    const myGarages = await this.db.db.select().from(garagesTable).where(eq(garagesTable.ownerId, ownerId));
    const garageIds = myGarages.filter((g) => !filters?.garageId || g.id === filters.garageId).map((g) => g.id);
    if (!garageIds.length) return [];
    const limit = Math.max(1, Math.min(100, filters?.limit ?? 50));
    const offset = Math.max(0, filters?.offset ?? 0);
    let rows = await this.db.db.select().from(serviceRequests).where(sql`${serviceRequests.garageId} = ANY(${garageIds}::uuid[])`).orderBy(sql`${serviceRequests.createdAt} DESC`);
    if (filters?.status) rows = rows.filter((r) => r.status === filters.status);
    if (filters?.serviceType) rows = rows.filter((r) => r.serviceType === filters.serviceType);
    if (filters?.dateFrom) rows = rows.filter((r) => !r.createdAt || new Date(r.createdAt) >= new Date(filters.dateFrom as string));
    if (filters?.dateTo) rows = rows.filter((r) => !r.createdAt || new Date(r.createdAt) <= new Date(filters.dateTo as string));
    const enriched = await Promise.all(rows.map(async (r) => this.enrichGarageRequest(r)));
    const searched = filters?.search
      ? enriched.filter((e) => {
          const s = filters.search!.toLowerCase();
          return [e.customerName, e.customerPhone, e.vehicle?.licensePlate, e.request.servicePackage, e.request.id].some((v) => (v ?? '').toLowerCase().includes(s));
        })
      : enriched;
    return searched.slice(offset, offset + limit);
  }

  async enrichGarageRequest(request: ServiceRequest) {
    const [customer] = await this.db.db.select().from(usersTable).where(eq(usersTable.id, request.customerId)).limit(1).catch(() => []);
    const [vehicle] = await this.db.db.select().from(vehiclesTable).where(eq(vehiclesTable.id, request.vehicleId)).limit(1).catch(() => []);
    const [garage] = await this.db.db.select().from(garagesTable).where(eq(garagesTable.id, request.garageId)).limit(1).catch(() => []);
    let address: unknown = null;
    if (request.addressId) {
      const [addr] = await this.db.db.select().from(customerAddresses).where(eq(customerAddresses.id, request.addressId)).limit(1).catch(() => []);
      address = addr ?? null;
    }
    const [quote] = await this.db.db.select().from(quotes).where(eq(quotes.serviceRequestId, request.id)).limit(1).catch(() => []);
    let unread = 0;
    try {
      const msgs = await this.db.db.select({ id: serviceMessages.id }).from(serviceMessages).where(and(eq(serviceMessages.serviceRequestId, request.id), eq(serviceMessages.isRead, false), sql`${serviceMessages.senderRole} = 'CUSTOMER'`));
      unread = msgs.length;
    } catch { unread = 0; }
    return {
      ...request,
      request,
      customerName: customer?.fullName ?? '',
      customerPhone: customer?.phone ?? null,
      customer: customer ? { id: customer.id, fullName: customer.fullName, phone: customer.phone, email: customer.email } : null,
      vehicle: vehicle ?? null,
      garageName: garage?.name ?? '',
      garage,
      address,
      latestQuote: quote ?? null,
      unreadMessageCount: unread,
    };
  }

  async getGarageJob(requestId: string, actor?: GarageActor) {
    const request = await this.getRequestById(requestId);
    await this.assertGarageActor(request, actor);
    const enriched = await this.enrichGarageRequest(request);
    const trackingLogs = await this.getTrackingLogs(requestId);
    const messages = await this.db.db.select().from(serviceMessages).where(eq(serviceMessages.serviceRequestId, requestId)).orderBy(sql`${serviceMessages.createdAt} ASC`).catch(() => [] as ServiceMessage[]);
    return { ...enriched, trackingLogs, messages };
  }

  async getTrackingLogs(requestId: string): Promise<Array<typeof serviceTrackingLogs.$inferSelect>> {
    return this.db.db.select().from(serviceTrackingLogs).where(eq(serviceTrackingLogs.serviceRequestId, requestId)).orderBy(sql`${serviceTrackingLogs.createdAt} ASC`);
  }

  async assertViewer(requestId: string, viewerId: string, role: string): Promise<ServiceRequest> {
    const request = await this.getRequestById(requestId);
    if (role === 'ADMIN') return request;
    if (role === 'CUSTOMER') {
      if (request.customerId !== viewerId) throw new ForbiddenException('Not a participant of this service request');
      return request;
    }
    await this.assertGarageActor(request, { userId: viewerId, role });
    return request;
  }

  async listMessages(
    requestId: string,
    viewerId: string,
    viewerRole: 'CUSTOMER' | 'GARAGE_OWNER' | 'ADMIN',
  ): Promise<ServiceMessage[]> {
    const request = await this.getRequestById(requestId);
    const ownerId = await this.garageOwnerId(request.garageId);
    const isParticipant =
      viewerRole === 'CUSTOMER'
        ? viewerId === request.customerId
        : viewerRole === 'GARAGE_OWNER'
          ? ownerId === viewerId
          : true;
    if (!isParticipant) throw new ForbiddenException('Not a participant of this service request');

    await this.db.db
      .update(serviceMessages)
      .set({ isRead: true })
      .where(and(eq(serviceMessages.serviceRequestId, requestId), sql`${serviceMessages.senderId} <> ${viewerId}`));

    return (await this.db.db
      .select()
      .from(serviceMessages)
      .where(eq(serviceMessages.serviceRequestId, requestId))
      .orderBy(sql`${serviceMessages.createdAt} ASC`)) as ServiceMessage[];
  }
}
