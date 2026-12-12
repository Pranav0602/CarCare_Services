import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, eq, sql } from 'drizzle-orm';
import { DatabaseService } from '../infra/database/database.service';
import { ServiceStatusGateway } from '../infra/sockets/service-status.gateway';
import { PushNotificationService } from '../infra/queues/push-notification.service';
import { QueueService } from '../infra/queues/queue.service';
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
  vehicles as vehiclesTable,
  garages as garagesTable,
} from '../infra/database/schema';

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

const FORWARD_ORDER: ServiceStatus[] = ['PENDING', 'QUOTED', 'ACCEPTED', 'IN_PROGRESS', 'READY', 'COMPLETED'];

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
  ) {}

  // ------------------------------------------------------------------ helpers

  async getRequestById(requestId: string): Promise<ServiceRequest> {
    const [row] = await this.db.db.select().from(serviceRequests).where(eq(serviceRequests.id, requestId)).limit(1);
    if (!row) throw new NotFoundException('Service request not found');
    return row as ServiceRequest;
  }

  private assertForward(from: ServiceStatus, to: ServiceStatus) {
    if (to === 'CANCELLED') return;
    const fi = FORWARD_ORDER.indexOf(from);
    const ti = FORWARD_ORDER.indexOf(to);
    if (fi === -1 || ti === -1 || ti < fi) {
      throw new BadRequestException(`Invalid status transition: ${from} -> ${to}`);
    }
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
    options?: { remarks?: string; mediaUrls?: string[]; metadata?: Record<string, unknown> },
  ): Promise<void> {
    await this.db.db.insert(serviceTrackingLogs).values({
      serviceRequestId: requestId,
      stageName: stage,
      remarks: options?.remarks?.trim() || undefined,
      mediaUrls: options?.mediaUrls?.length ? options.mediaUrls : undefined,
    });
  }

  async getGarageOwnerId(garageId: string): Promise<string | undefined> {
    const [garage] = await this.db.db.select().from(garagesTable).where(eq(garagesTable.id, garageId)).limit(1);
    return garage?.ownerId;
  }

  private async garageOwnerId(garageId: string): Promise<string | undefined> {
    return this.getGarageOwnerId(garageId);
  }

  // ------------------------------------------------------------------ create

  async create(customerId: string, dto: CreateServiceRequestDto): Promise<ServiceRequest> {
    const [vehicle] = await this.db.db.select().from(vehiclesTable).where(eq(vehiclesTable.id, dto.vehicleId)).limit(1);
    if (!vehicle || vehicle.userId !== customerId) {
      throw new BadRequestException('Vehicle not found for this user');
    }
    const [garage] = await this.db.db.select().from(garagesTable).where(eq(garagesTable.id, dto.garageId)).limit(1);
    if (!garage) throw new BadRequestException('Garage not found');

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

    const [request] = await this.db.db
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
    if (!request) throw new BadRequestException('Failed to create service request');

    await this.addTrackingLog(request.id, 'REQUESTED', {
      remarks: request.servicePackage ?? request.notes ?? undefined,
    });

    this.gateway.emitServiceStatus(customerId, { requestId: request.id, status: 'PENDING', stage: 'REQUESTED' });
    await this.push.sendToUser(customerId, 'Service request received', `We received your request with ${garage.name}.`);

    const expiryMinutes = Number(this.config.get('SERVICE_REQUEST_EXPIRY_MINUTES', '30'));
    await this.queues.enqueueServiceRequestExpiry(request.id, expiryMinutes);
    return request;
  }

  // ------------------------------------------------------------------ garage

  async accept(garageId: string, requestId: string): Promise<ServiceRequest> {
    const request = await this.assertParticipant(requestId, undefined, garageId);
    if (request.status !== 'PENDING') throw new BadRequestException('Service request is not in PENDING state');

    await this.db.db.update(serviceRequests).set({ status: 'QUOTED' }).where(eq(serviceRequests.id, requestId));
    await this.addTrackingLog(requestId, 'QUOTED', { remarks: 'Request accepted by garage' });

    this.gateway.emitServiceStatus(request.customerId, { requestId, status: 'QUOTED', stage: 'QUOTED', garageId });
    this.gateway.emitGarageStatus(garageId, { requestId, status: 'QUOTED', stage: 'QUOTED' });
    return this.getRequestById(requestId);
  }

  async sendQuote(garageId: string, requestId: string, dto: { items: QuoteItemDto[]; tax?: number; total?: number }): Promise<Quote> {
    const request = await this.assertParticipant(requestId, undefined, garageId);
    if (request.status !== 'QUOTED') throw new BadRequestException('Service request is not in QUOTED state');
    if (!dto.items?.length) throw new BadRequestException('Quote requires at least one item');

    const [quote] = await this.db.db
      .insert(quotes)
      .values({
        serviceRequestId: requestId,
        garageId,
        items: dto.items.map((item) => ({
          description: item.description,
          qty: Math.max(1, Math.round(item.qty ?? 1)),
          unit_price: Number(item.unitPrice ?? 0),
        })),
        tax: String(dto.tax ?? 0),
        total: dto.total !== undefined ? String(dto.total) : undefined,
        status: 'PENDING',
      })
      .returning();
    if (!quote) throw new BadRequestException('Failed to create quote');

    this.gateway.emitQuoteSubmitted(request.customerId, {
      requestId,
      quoteId: quote.id,
      garageId,
      total: quote.total ?? null,
      status: 'PENDING',
    });
    await this.push.sendToUser(request.customerId, 'New quote', 'Garage sent you an itemized estimate. Review it now.');
    return quote;
  }

  async updateQuoteItems(garageId: string, requestId: string, items: QuoteItemDto[]): Promise<Quote> {
    const request = await this.assertParticipant(requestId, undefined, garageId);
    const [quote] = await this.db.db.select().from(quotes).where(eq(quotes.serviceRequestId, requestId)).limit(1);
    if (!quote) throw new NotFoundException('Quote not found');
    if (quote.status !== 'PENDING') throw new BadRequestException('Quote is not in PENDING state');

    const normalized = items.map((item) => ({
      description: item.description,
      qty: Math.max(1, Math.round(item.qty ?? 1)),
      unit_price: Number(item.unitPrice ?? 0),
    }));
    const [updated] = await this.db.db
      .update(quotes)
      .set({ items: normalized })
      .where(eq(quotes.id, quote.id))
      .returning();

    this.gateway.emitQuoteUpdated(request.customerId, {
      requestId,
      quoteId: quote.id,
      status: 'PENDING',
      total: updated.total,
    });
    return updated as Quote;
  }

  async markStage(garageId: string, requestId: string, dto: MarkStageDto): Promise<ServiceRequest> {
    const request = await this.assertParticipant(requestId, undefined, garageId);
    if (dto.stage === 'REQUESTED' || dto.stage === 'CHECKED_IN' || dto.stage === 'CANCELLED') {
      throw new BadRequestException(`Stage '${dto.stage}' is not allowed here`);
    }
    const toStatus = STAGE_STATUS[dto.stage];
    this.assertForward(request.status, toStatus);

    await this.db.db.update(serviceRequests).set({ status: toStatus }).where(eq(serviceRequests.id, requestId));
    await this.addTrackingLog(requestId, dto.stage, { remarks: dto.remarks, mediaUrls: dto.mediaUrls });

    this.gateway.emitServiceStatus(request.customerId, { requestId, status: toStatus, stage: dto.stage, garageId });
    this.gateway.emitGarageStatus(garageId, { requestId, status: toStatus, stage: dto.stage });
    return this.getRequestById(requestId);
  }

  async garageCancel(garageId: string, requestId: string): Promise<ServiceRequest> {
    const request = await this.assertParticipant(requestId, undefined, garageId);
    if (request.status === 'COMPLETED' || request.status === 'CANCELLED') {
      throw new BadRequestException('Cannot cancel a completed service request');
    }
    await this.db.db.update(serviceRequests).set({ status: 'CANCELLED' }).where(eq(serviceRequests.id, requestId));
    await this.addTrackingLog(requestId, 'CANCELLED', { remarks: 'Cancelled by garage' });
    this.gateway.emitServiceStatus(request.customerId, { requestId, status: 'CANCELLED', stage: 'CANCELLED', garageId });
    this.gateway.emitGarageStatus(garageId, { requestId, status: 'CANCELLED', stage: 'CANCELLED' });
    return this.getRequestById(requestId);
  }

  // ------------------------------------------------------------------ customer

  async approveQuote(customerId: string, requestId: string): Promise<ServiceRequest> {
    const request = await this.assertParticipant(requestId, customerId);
    const [quote] = await this.db.db.select().from(quotes).where(eq(quotes.serviceRequestId, requestId)).limit(1);
    if (!quote) throw new NotFoundException('Quote not found');
    if (quote.status === 'REJECTED') throw new BadRequestException('Quote was rejected');

    await this.db.db.update(quotes).set({ status: 'APPROVED' }).where(eq(quotes.id, quote.id));

    if (request.status === 'QUOTED') {
      await this.db.db.update(serviceRequests).set({ status: 'ACCEPTED' }).where(eq(serviceRequests.id, requestId));
      await this.addTrackingLog(requestId, 'CHECKED_IN', {
        remarks: 'Customer approved quote; vehicle checked in',
      });
      const updated = await this.getRequestById(requestId);
      this.gateway.emitServiceStatus(customerId, { requestId, status: 'ACCEPTED', stage: 'CHECKED_IN', garageId: request.garageId });
      this.gateway.emitGarageStatus(request.garageId, { requestId, status: 'ACCEPTED', stage: 'CHECKED_IN' });
      return updated;
    }
    return request;
  }

  async rejectQuote(customerId: string, requestId: string): Promise<ServiceRequest> {
    const request = await this.assertParticipant(requestId, customerId);
    const [quote] = await this.db.db.select().from(quotes).where(eq(quotes.serviceRequestId, requestId)).limit(1);
    if (!quote) throw new NotFoundException('Quote not found');
    if (quote.status !== 'PENDING') throw new BadRequestException('Quote is no longer pending');

    await this.db.db.update(quotes).set({ status: 'REJECTED' }).where(eq(quotes.id, quote.id));
    await this.db.db.update(serviceRequests).set({ status: 'CANCELLED' }).where(eq(serviceRequests.id, requestId));
    await this.addTrackingLog(requestId, 'CANCELLED', { remarks: 'Customer rejected the quote' });
    this.gateway.emitServiceStatus(customerId, { requestId, status: 'CANCELLED', stage: 'CANCELLED', garageId: request.garageId });
    this.gateway.emitGarageStatus(request.garageId, { requestId, status: 'CANCELLED', stage: 'CANCELLED' });
    return this.getRequestById(requestId);
  }

  async cancel(customerId: string, requestId: string, reason?: string): Promise<ServiceRequest> {
    const request = await this.assertParticipant(requestId, customerId);
    if (request.status === 'COMPLETED' || request.status === 'CANCELLED') {
      throw new BadRequestException('Cannot cancel a completed service request');
    }
    await this.db.db.update(serviceRequests).set({ status: 'CANCELLED' }).where(eq(serviceRequests.id, requestId));
    await this.addTrackingLog(requestId, 'CANCELLED', { remarks: reason });
    this.gateway.emitServiceStatus(customerId, { requestId, status: 'CANCELLED', stage: 'CANCELLED', garageId: request.garageId });
    this.gateway.emitGarageStatus(request.garageId, { requestId, status: 'CANCELLED', stage: 'CANCELLED' });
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
    return message as ServiceMessage;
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
