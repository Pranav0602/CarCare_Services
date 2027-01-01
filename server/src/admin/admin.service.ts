import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, gte, ilike, lte, or, sql } from 'drizzle-orm';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { DatabaseService } from '../infra/database/database.service';
import { AuditService } from '../common/audit/audit.service';
import { AuthService } from '../auth/auth.service';
import { ServiceStatusGateway } from '../infra/sockets/service-status.gateway';
import { PushNotificationService } from '../infra/queues/push-notification.service';
import { ServiceRequestsService } from '../service-requests/service-requests.service';
import { ReviewsService } from '../reviews/reviews.service';
import {
  auditLogs,
  garages as garagesTable,
  garageServices,
  platformSettings,
  quotes,
  reviews as reviewsTable,
  serviceMessages,
  serviceRequests,
  servicesCatalog,
  serviceTrackingLogs,
  users as usersTable,
  vehicles as vehiclesTable,
  customerAddresses,
} from '../infra/database/schema';

export interface AdminActor {
  userId: string;
  role?: string;
  ip?: string;
}

@Injectable()
export class AdminService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
    private readonly auth: AuthService,
    private readonly gateway: ServiceStatusGateway,
    private readonly push: PushNotificationService,
    private readonly requestsSvc: ServiceRequestsService,
    private readonly reviewsSvc: ReviewsService,
  ) {}

  private async countActiveAdmins(): Promise<number> {
    const rows = await this.db.db.select({ id: usersTable.id }).from(usersTable).where(and(eq(usersTable.role, 'ADMIN'), eq(usersTable.accountStatus, 'ACTIVE')));
    return rows.length;
  }

  // ------------------------------------------------------------------ dashboard

  async getDashboard() {
    const [userRows, garageRows, requestRows, reviewRows] = await Promise.all([
      this.db.db.select({ role: usersTable.role, accountStatus: usersTable.accountStatus }).from(usersTable),
      this.db.db.select({ verificationStatus: garagesTable.verificationStatus, isVerified: garagesTable.isVerified, commissionRate: garagesTable.commissionRate }).from(garagesTable),
      this.db.db.select({ status: serviceRequests.status, totalAmount: serviceRequests.totalAmount, commissionAmount: serviceRequests.commissionAmount, garageId: serviceRequests.garageId, createdAt: serviceRequests.createdAt }).from(serviceRequests),
      this.db.db.select({ id: reviewsTable.id }).from(reviewsTable).where(eq(reviewsTable.isHidden, false)),
    ]);
    const usersByRole: Record<string, number> = {};
    const usersByStatus: Record<string, number> = {};
    for (const u of userRows) {
      usersByRole[u.role] = (usersByRole[u.role] ?? 0) + 1;
      usersByStatus[u.accountStatus ?? 'ACTIVE'] = (usersByStatus[u.accountStatus ?? 'ACTIVE'] ?? 0) + 1;
    }
    const garagesByStatus: Record<string, number> = {};
    for (const g of garageRows) {
      const key = g.verificationStatus ?? (g.isVerified ? 'APPROVED' : 'PENDING');
      garagesByStatus[key] = (garagesByStatus[key] ?? 0) + 1;
    }
    const requestsByStatus: Record<string, number> = {};
    let gmv = 0;
    let commission = 0;
    let cancelled = 0;
    const staleCutoff = Date.now() - 30 * 60 * 1000;
    let stalePending = 0;
    const perGarage: Record<string, { count: number; revenue: number }> = {};
    for (const r of requestRows) {
      requestsByStatus[r.status] = (requestsByStatus[r.status] ?? 0) + 1;
      if (r.status === 'CANCELLED') cancelled++;
      if (r.status === 'PENDING' && r.createdAt && new Date(r.createdAt).getTime() < staleCutoff) stalePending++;
      if (r.status === 'COMPLETED') {
        const amt = Number(r.totalAmount ?? 0);
        gmv += amt;
        commission += r.commissionAmount ? Number(r.commissionAmount) : amt * 0.1;
        perGarage[r.garageId] = perGarage[r.garageId] ?? { count: 0, revenue: 0 };
        perGarage[r.garageId].count++;
        perGarage[r.garageId].revenue += amt;
      }
    }
    const totalRequests = requestRows.length;
    const topGarages = Object.entries(perGarage).sort((a, b) => b[1].revenue - a[1].revenue).slice(0, 5).map(([garageId, v]) => ({ garageId, ...v }));
    const trend = async (days: number) => {
      const since = new Date(Date.now() - days * 86400000);
      const rows = await this.db.db.select({ id: serviceRequests.id }).from(serviceRequests).where(gte(serviceRequests.createdAt, since));
      return rows.length;
    };
    const [last7, last30] = [await trend(7).catch(() => 0), await trend(30).catch(() => 0)];
    return {
      totalUsers: userRows.length,
      usersByRole,
      usersByStatus,
      totalGarages: garageRows.length,
      garagesByVerificationStatus: garagesByStatus,
      pendingGarages: garagesByStatus['PENDING'] ?? 0,
      totalRequests,
      requestsByStatus,
      stalePendingRequests: stalePending,
      completedRevenue: Math.round(gmv * 100) / 100,
      estimatedCommission: Math.round(commission * 100) / 100,
      cancellationRate: totalRequests ? Math.round((cancelled / totalRequests) * 10000) / 100 : 0,
      visibleReviews: reviewRows.length,
      trends: { last7Days: last7, last30Days: last30 },
      topGarages,
    };
  }

  // ------------------------------------------------------------------ garages

  async listGarages(filters?: { verificationStatus?: string; isAcceptingOrders?: boolean; city?: string; search?: string; limit?: number; offset?: number }) {
    let rows = await this.db.db.select().from(garagesTable).orderBy(sql`${garagesTable.createdAt} DESC`);
    if (filters?.verificationStatus) rows = rows.filter((g) => g.verificationStatus === filters.verificationStatus);
    if (filters?.isAcceptingOrders !== undefined) rows = rows.filter((g) => g.isAcceptingOrders === filters.isAcceptingOrders);
    if (filters?.city) rows = rows.filter((g) => (g.city ?? '').toLowerCase() === filters.city!.toLowerCase());
    if (filters?.search) {
      const s = filters.search.toLowerCase();
      const owners = await this.db.db.select({ id: usersTable.id, fullName: usersTable.fullName, phone: usersTable.phone }).from(usersTable);
      const ownerMap = new Map(owners.map((o) => [o.id, o]));
      rows = rows.filter((g) => [g.name, g.phone, ownerMap.get(g.ownerId ?? '')?.fullName, ownerMap.get(g.ownerId ?? '')?.phone].some((v) => (v ?? '').toLowerCase().includes(s)));
    }
    const limit = Math.max(1, Math.min(100, filters?.limit ?? 50));
    const offset = Math.max(0, filters?.offset ?? 0);
    return { garages: rows.slice(offset, offset + limit), total: rows.length };
  }

  async getGarage(id: string) {
    const [garage] = await this.db.db.select().from(garagesTable).where(eq(garagesTable.id, id)).limit(1);
    if (!garage) throw new NotFoundException('Garage not found');
    const [owner] = garage.ownerId ? await this.db.db.select().from(usersTable).where(eq(usersTable.id, garage.ownerId)).limit(1) : [];
    const serviceRows = await this.db.db.select().from(garageServices).where(eq(garageServices.garageId, id));
    const catalogRows = await this.db.db.select().from(servicesCatalog).catch(() => [] as Array<{ id: string; name: string }>);
    const catalogNames = new Map(catalogRows.map((c) => [c.id, c.name]));
    const services = serviceRows.map((s) => ({ ...s, serviceName: catalogNames.get(s.serviceId) ?? null }));
    const recentRequests = await this.db.db.select().from(serviceRequests).where(eq(serviceRequests.garageId, id)).orderBy(sql`${serviceRequests.createdAt} DESC`).limit(10);
    const audit = await this.db.db.select().from(auditLogs).where(eq(auditLogs.entityId, id)).orderBy(sql`${auditLogs.createdAt} DESC`).limit(20).catch(() => []);
    const { passwordHash: _ph, ...safeOwner } = (owner ?? {}) as Record<string, unknown>;
    return { garage, owner: owner ? safeOwner : null, services, recentRequests, auditHistory: audit };
  }

  async verifyGarage(id: string, dto: { action: 'APPROVE' | 'REJECT' | 'SUSPEND'; reason?: string }, actor: AdminActor) {
    const [garage] = await this.db.db.select().from(garagesTable).where(eq(garagesTable.id, id)).limit(1);
    if (!garage) throw new NotFoundException('Garage not found');
    const now = new Date();
    const current = garage.verificationStatus ?? 'PENDING';
    let patch: Record<string, unknown> = { updatedAt: now };
    if (dto.action === 'APPROVE') {
      if (current === 'APPROVED') throw new BadRequestException('Garage is already approved');
      // Reactivation also reopens orders (fixes approved-but-closed garages).
      patch = { ...patch, verificationStatus: 'APPROVED', isVerified: true, verifiedBy: actor.userId, verifiedAt: now, rejectionReason: null, isAcceptingOrders: true };
    } else if (dto.action === 'REJECT') {
      if (!dto.reason?.trim()) throw new BadRequestException('A reason is required to reject a garage');
      if (current === 'REJECTED') throw new BadRequestException('Garage is already rejected');
      patch = { ...patch, verificationStatus: 'REJECTED', isVerified: false, rejectionReason: dto.reason.trim(), verifiedBy: actor.userId, verifiedAt: now, isAcceptingOrders: false };
    } else {
      if (!dto.reason?.trim()) throw new BadRequestException('A reason is required to suspend a garage');
      if (current === 'SUSPENDED') throw new BadRequestException('Garage is already suspended');
      patch = { ...patch, verificationStatus: 'SUSPENDED', isVerified: false, rejectionReason: dto.reason.trim(), isAcceptingOrders: false };
    }
    const [updated] = await this.db.db.update(garagesTable).set(patch).where(eq(garagesTable.id, id)).returning();
    await this.audit.record({ actorId: actor.userId, actorRole: actor.role ?? 'ADMIN', action: `garage.${dto.action.toLowerCase()}`, entityType: 'garage', entityId: id, metadata: { reason: dto.reason ?? null, previousStatus: garage.verificationStatus }, ipAddress: actor.ip });
    if (garage.ownerId) {
      const title = dto.action === 'APPROVE' ? 'Garage approved' : dto.action === 'REJECT' ? 'Garage verification rejected' : 'Garage suspended';
      await this.push.sendToUser(garage.ownerId, title, dto.reason?.trim() || `Your garage verification status is now ${dto.action}.`).catch(() => undefined);
    }
    this.gateway.emitAdminEvent({ type: 'garage.verification', garageId: id, status: updated.verificationStatus });
    return updated;
  }

  async patchGarage(id: string, dto: { commissionRate?: number; fulfillmentType?: string; isAcceptingOrders?: boolean; ownerId?: string }, actor: AdminActor) {
    const [garage] = await this.db.db.select().from(garagesTable).where(eq(garagesTable.id, id)).limit(1);
    if (!garage) throw new NotFoundException('Garage not found');
    const patch: Record<string, unknown> = { updatedAt: new Date() };
    if (dto.commissionRate !== undefined) patch.commissionRate = String(dto.commissionRate);
    if (dto.fulfillmentType !== undefined) patch.fulfillmentType = dto.fulfillmentType;
    if (dto.isAcceptingOrders !== undefined) patch.isAcceptingOrders = dto.isAcceptingOrders;
    if (dto.ownerId !== undefined) patch.ownerId = dto.ownerId;
    const [updated] = await this.db.db.update(garagesTable).set(patch).where(eq(garagesTable.id, id)).returning();
    await this.audit.record({ actorId: actor.userId, actorRole: 'ADMIN', action: 'garage.patch', entityType: 'garage', entityId: id, metadata: dto, ipAddress: actor.ip });
    return updated;
  }

  // ------------------------------------------------------------------ users

  async listUsers(filters?: { role?: string; accountStatus?: string; search?: string; limit?: number; offset?: number }) {
    let rows = await this.db.db.select().from(usersTable).orderBy(sql`${usersTable.createdAt} DESC`);
    if (filters?.role) rows = rows.filter((u) => u.role === filters.role);
    if (filters?.accountStatus) rows = rows.filter((u) => (u.accountStatus ?? 'ACTIVE') === filters.accountStatus);
    if (filters?.search) {
      const s = filters.search.toLowerCase();
      rows = rows.filter((u) => [u.fullName, u.phone, u.email].some((v) => (v ?? '').toLowerCase().includes(s)));
    }
    const limit = Math.max(1, Math.min(100, filters?.limit ?? 50));
    const offset = Math.max(0, filters?.offset ?? 0);
    return {
      users: rows.slice(offset, offset + limit).map(({ passwordHash: _p, ...u }) => u),
      total: rows.length,
    };
  }

  async getUser(id: string) {
    const [user] = await this.db.db.select().from(usersTable).where(eq(usersTable.id, id)).limit(1);
    if (!user) throw new NotFoundException('User not found');
    const { passwordHash: _p, ...safe } = user;
    const vehicles = await this.db.db.select().from(vehiclesTable).where(eq(vehiclesTable.userId, id)).catch(() => []);
    const addresses = await this.db.db.select().from(customerAddresses).where(eq(customerAddresses.customerId, id)).catch(() => []);
    const garages = await this.db.db.select().from(garagesTable).where(eq(garagesTable.ownerId, id)).catch(() => []);
    const bookingCount = (await this.db.db.select({ id: serviceRequests.id }).from(serviceRequests).where(eq(serviceRequests.customerId, id)).catch(() => [])).length;
    const audit = await this.db.db.select().from(auditLogs).where(eq(auditLogs.entityId, id)).orderBy(sql`${auditLogs.createdAt} DESC`).limit(20).catch(() => []);
    return { user: safe, vehicles, addresses, garages, bookingCount, auditTrail: audit };
  }

  async createUser(dto: { role: 'GARAGE_OWNER' | 'ADMIN'; phone?: string; email?: string; fullName?: string; password?: string }, actor: AdminActor) {
    if (!dto.phone && !dto.email) throw new BadRequestException('phone or email is required');
    // Friendly duplicate check instead of a raw unique-violation 500.
    const dupConditions = [];
    if (dto.phone) dupConditions.push(eq(usersTable.phone, dto.phone));
    if (dto.email) dupConditions.push(sql`lower(${usersTable.email}) = lower(${dto.email})`);
    if (dupConditions.length) {
      const [dup] = await this.db.db.select({ id: usersTable.id }).from(usersTable).where(or(...dupConditions)).limit(1);
      if (dup) throw new BadRequestException('An account with this phone or email already exists');
    }
    const generated = !dto.password;
    const password = dto.password ?? randomBytes(9).toString('base64url') + 'A1!';
    const hash = await bcrypt.hash(password, 10);
    const [created] = await this.db.db.insert(usersTable).values({
      role: dto.role,
      phone: dto.phone ?? null,
      email: dto.email ?? null,
      fullName: dto.fullName ?? '',
      passwordHash: hash,
      mustChangePassword: true,
      isVerified: false,
    }).returning();
    if (!created) throw new BadRequestException('Failed to create user');
    await this.audit.record({ actorId: actor.userId, actorRole: 'ADMIN', action: 'user.create', entityType: 'user', entityId: created.id, metadata: { role: dto.role }, ipAddress: actor.ip });
    const { passwordHash: _p, ...safe } = created;
    return { user: safe, ...(generated ? { temporaryPassword: password } : {}) };
  }

  async updateUserStatus(id: string, dto: { status: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED'; reason?: string }, actor: AdminActor) {
    const [user] = await this.db.db.select().from(usersTable).where(eq(usersTable.id, id)).limit(1);
    if (!user) throw new NotFoundException('User not found');
    if (id === actor.userId) throw new ForbiddenException('You cannot suspend your own account');
    if (dto.status !== 'ACTIVE' && user.role === 'ADMIN' && (await this.countActiveAdmins()) <= 1) {
      throw new ForbiddenException('Cannot suspend the last active admin');
    }
    const [updated] = await this.db.db.update(usersTable).set({
      accountStatus: dto.status,
      suspensionReason: dto.status === 'ACTIVE' ? null : dto.reason?.trim() || null,
      suspendedAt: dto.status === 'ACTIVE' ? null : new Date(),
      suspendedBy: dto.status === 'ACTIVE' ? null : actor.userId,
      updatedAt: new Date(),
    }).where(eq(usersTable.id, id)).returning();
    if (dto.status !== 'ACTIVE') await this.auth.revokeUserTokens(id).catch(() => undefined);
    await this.audit.record({ actorId: actor.userId, actorRole: 'ADMIN', action: 'user.status', entityType: 'user', entityId: id, metadata: { status: dto.status, reason: dto.reason ?? null }, ipAddress: actor.ip });
    const { passwordHash: _p, ...safe } = updated;
    return safe;
  }

  async updateUserRole(id: string, role: string, actor: AdminActor) {
    const [user] = await this.db.db.select().from(usersTable).where(eq(usersTable.id, id)).limit(1);
    if (!user) throw new NotFoundException('User not found');
    if (id === actor.userId && role !== user.role) throw new ForbiddenException('You cannot change your own role');
    if (user.role === 'ADMIN' && role !== 'ADMIN' && (await this.countActiveAdmins()) <= 1) {
      throw new ForbiddenException('Cannot remove the last active admin');
    }
    const [updated] = await this.db.db.update(usersTable).set({ role, updatedAt: new Date() }).where(eq(usersTable.id, id)).returning();
    await this.auth.revokeUserTokens(id).catch(() => undefined);
    await this.audit.record({ actorId: actor.userId, actorRole: 'ADMIN', action: 'user.role', entityType: 'user', entityId: id, metadata: { from: user.role, to: role }, ipAddress: actor.ip });
    const { passwordHash: _p, ...safe } = updated;
    return safe;
  }

  async revokeSessions(id: string, actor: AdminActor) {
    await this.auth.revokeUserTokens(id);
    await this.audit.record({ actorId: actor.userId, actorRole: 'ADMIN', action: 'user.revoke_sessions', entityType: 'user', entityId: id, ipAddress: actor.ip });
    return { ok: true };
  }

  // ------------------------------------------------------------------ service requests

  async listRequests(filters?: { status?: string; garageId?: string; customerId?: string; dateFrom?: string; dateTo?: string; staleOnly?: boolean; search?: string; limit?: number; offset?: number }) {
    let rows = await this.db.db.select().from(serviceRequests).orderBy(sql`${serviceRequests.createdAt} DESC`);
    if (filters?.status) rows = rows.filter((r) => r.status === filters.status);
    if (filters?.garageId) rows = rows.filter((r) => r.garageId === filters.garageId);
    if (filters?.customerId) rows = rows.filter((r) => r.customerId === filters.customerId);
    if (filters?.dateFrom) rows = rows.filter((r) => r.createdAt && new Date(r.createdAt) >= new Date(filters.dateFrom as string));
    if (filters?.dateTo) rows = rows.filter((r) => r.createdAt && new Date(r.createdAt) <= new Date(filters.dateTo as string));
    if (filters?.staleOnly) {
      const cutoff = Date.now() - 30 * 60 * 1000;
      rows = rows.filter((r) => (r.status === 'PENDING' || r.status === 'QUOTED') && r.createdAt && new Date(r.createdAt).getTime() < cutoff);
    }
    if (filters?.search) {
      const s = filters.search.toLowerCase();
      rows = rows.filter((r) => [r.id, r.servicePackage].some((v) => (v ?? '').toLowerCase().includes(s)));
    }
    const limit = Math.max(1, Math.min(100, filters?.limit ?? 50));
    const offset = Math.max(0, filters?.offset ?? 0);
    const page = rows.slice(offset, offset + limit);
    const enriched = await Promise.all(page.map((r) => this.requestsSvc.enrichGarageRequest(r).catch(() => ({ ...r, request: r }))));
    return { requests: enriched, total: rows.length };
  }

  async getRequest(id: string) {
    const request = await this.requestsSvc.getRequestById(id);
    const enriched = await this.requestsSvc.enrichGarageRequest(request);
    const [quote] = await this.db.db.select().from(quotes).where(eq(quotes.serviceRequestId, id)).limit(1);
    const messages = await this.db.db.select().from(serviceMessages).where(eq(serviceMessages.serviceRequestId, id)).orderBy(sql`${serviceMessages.createdAt} ASC`);
    const trackingLogs = await this.requestsSvc.getTrackingLogs(id);
    const audit = await this.db.db.select().from(auditLogs).where(eq(auditLogs.entityId, id)).orderBy(sql`${auditLogs.createdAt} DESC`).limit(20).catch(() => []);
    return { ...enriched, quote: quote ?? null, messages, trackingLogs, auditHistory: audit };
  }

  async cancelRequest(id: string, reason: string, actor: AdminActor) {
    const request = await this.requestsSvc.getRequestById(id);
    if (request.status === 'COMPLETED' || request.status === 'CANCELLED') throw new BadRequestException('Request is already terminal');
    await this.db.db.update(serviceRequests).set({ status: 'CANCELLED', cancelledByRole: 'ADMIN', cancellationReason: reason.trim() }).where(eq(serviceRequests.id, id));
    await this.requestsSvc.addTrackingLog(id, 'CANCELLED', { remarks: `Cancelled by admin: ${reason.trim()}` });
    this.gateway.emitServiceStatus(request.customerId, { requestId: id, status: 'CANCELLED', stage: 'CANCELLED', garageId: request.garageId });
    this.gateway.emitGarageStatus(request.garageId, { requestId: id, status: 'CANCELLED', stage: 'CANCELLED' });
    await this.push.sendToUser(request.customerId, 'Booking cancelled by admin', reason.trim()).catch(() => undefined);
    await this.requestsSvc.pushToGarageOwner(request.garageId, 'Booking cancelled by admin', reason.trim());
    await this.audit.record({ actorId: actor.userId, actorRole: 'ADMIN', action: 'request.cancel', entityType: 'service_request', entityId: id, metadata: { reason }, ipAddress: actor.ip });
    this.gateway.emitAdminEvent({ type: 'request.cancel', requestId: id });
    return this.requestsSvc.getRequestById(id);
  }

  async reassignRequest(id: string, dto: { garageId: string; reason?: string }, actor: AdminActor) {
    const request = await this.requestsSvc.getRequestById(id);
    if (request.status === 'COMPLETED' || request.status === 'CANCELLED') {
      throw new BadRequestException('Terminal requests cannot be reassigned');
    }
    const [newGarage] = await this.db.db.select().from(garagesTable).where(eq(garagesTable.id, dto.garageId)).limit(1);
    if (!newGarage) throw new NotFoundException('Target garage not found');
    if (newGarage.verificationStatus !== 'APPROVED' || !newGarage.isAcceptingOrders) {
      throw new BadRequestException('Target garage must be approved and accepting orders');
    }
    const oldGarageId = request.garageId;
    await this.db.db.update(serviceRequests).set({ garageId: dto.garageId, status: 'PENDING' }).where(eq(serviceRequests.id, id));
    await this.requestsSvc.addTrackingLog(id, 'REQUESTED', { remarks: `Reassigned by admin to ${newGarage.name}${dto.reason ? `: ${dto.reason}` : ''}` });
    await this.db.db.update(quotes).set({ status: 'REJECTED' }).where(eq(quotes.serviceRequestId, id)).catch(() => undefined);
    this.gateway.emitServiceStatus(request.customerId, { requestId: id, status: 'PENDING', stage: 'REQUESTED', garageId: dto.garageId });
    this.gateway.emitGarageStatus(dto.garageId, { requestId: id, status: 'PENDING', stage: 'REQUESTED' });
    this.gateway.emitGarageStatus(oldGarageId, { requestId: id, status: 'PENDING', stage: 'REQUESTED' });
    await this.push.sendToUser(request.customerId, 'Garage changed', `Your booking was reassigned to ${newGarage.name}.`).catch(() => undefined);
    await this.requestsSvc.pushToGarageOwner(dto.garageId, 'New booking reassigned', 'A booking was reassigned to your garage.');
    await this.requestsSvc.pushToGarageOwner(oldGarageId, 'Booking reassigned', 'A booking was reassigned away from your garage.');
    await this.audit.record({ actorId: actor.userId, actorRole: 'ADMIN', action: 'request.reassign', entityType: 'service_request', entityId: id, metadata: { fromGarageId: oldGarageId, toGarageId: dto.garageId, reason: dto.reason ?? null }, ipAddress: actor.ip });
    this.gateway.emitAdminEvent({ type: 'request.reassign', requestId: id, toGarageId: dto.garageId });
    return this.requestsSvc.getRequestById(id);
  }

  async overrideStatus(id: string, dto: { status: string; reason: string }, actor: AdminActor) {
    const request = await this.requestsSvc.getRequestById(id);
    if (request.status === 'COMPLETED' || request.status === 'CANCELLED') {
      throw new BadRequestException('Terminal requests cannot be overridden');
    }
    const patch: Record<string, unknown> = { status: dto.status };
    if (dto.status === 'COMPLETED') patch.completedAt = new Date();
    if (dto.status === 'CANCELLED') { patch.cancelledByRole = 'ADMIN'; patch.cancellationReason = dto.reason; }
    await this.db.db.update(serviceRequests).set(patch).where(eq(serviceRequests.id, id));
    const stageMap: Record<string, string> = { PENDING: 'REQUESTED', QUOTED: 'QUOTED', ACCEPTED: 'CHECKED_IN', IN_PROGRESS: 'IN_PROGRESS', READY: 'READY', COMPLETED: 'COMPLETED', CANCELLED: 'CANCELLED' };
    await this.requestsSvc.addTrackingLog(id, (stageMap[dto.status] ?? 'IN_PROGRESS') as never, { remarks: `Admin override: ${dto.reason}` });
    this.gateway.emitServiceStatus(request.customerId, { requestId: id, status: dto.status as never, stage: (stageMap[dto.status] ?? 'IN_PROGRESS') as never, garageId: request.garageId });
    this.gateway.emitGarageStatus(request.garageId, { requestId: id, status: dto.status as never, stage: (stageMap[dto.status] ?? 'IN_PROGRESS') as never });
    await this.push.sendToUser(request.customerId, `Status: ${dto.status}`, dto.reason).catch(() => undefined);
    await this.audit.record({ actorId: actor.userId, actorRole: 'ADMIN', action: 'request.override_status', entityType: 'service_request', entityId: id, metadata: { to: dto.status, reason: dto.reason }, ipAddress: actor.ip });
    this.gateway.emitAdminEvent({ type: 'request.override', requestId: id, status: dto.status });
    return this.requestsSvc.getRequestById(id);
  }

  async updatePayout(id: string, payoutStatus: string, actor: AdminActor) {
    const request = await this.requestsSvc.getRequestById(id);
    if (request.status !== 'COMPLETED') {
      throw new BadRequestException('Payout status can only be set on completed requests');
    }
    const [updated] = await this.db.db.update(serviceRequests).set({ payoutStatus }).where(eq(serviceRequests.id, id)).returning();
    await this.audit.record({ actorId: actor.userId, actorRole: 'ADMIN', action: 'request.payout', entityType: 'service_request', entityId: id, metadata: { payoutStatus }, ipAddress: actor.ip });
    return updated;
  }

  // ------------------------------------------------------------------ catalog

  async createCatalog(dto: { name: string; category?: string; description?: string; iconUrl?: string }, actor: AdminActor) {
    if (!dto.name?.trim()) throw new BadRequestException('name is required');
    const [created] = await this.db.db.insert(servicesCatalog).values({ name: dto.name.trim(), category: dto.category, description: dto.description, iconUrl: dto.iconUrl }).returning();
    await this.audit.record({ actorId: actor.userId, actorRole: 'ADMIN', action: 'catalog.create', entityType: 'services_catalog', entityId: created.id, ipAddress: actor.ip });
    return created;
  }

  async updateCatalog(id: string, dto: { name?: string; category?: string; description?: string; iconUrl?: string }, actor: AdminActor) {
    const [updated] = await this.db.db.update(servicesCatalog).set(dto).where(eq(servicesCatalog.id, id)).returning();
    if (!updated) throw new NotFoundException('Catalog service not found');
    await this.audit.record({ actorId: actor.userId, actorRole: 'ADMIN', action: 'catalog.update', entityType: 'services_catalog', entityId: id, metadata: dto, ipAddress: actor.ip });
    return updated;
  }

  async deleteCatalog(id: string, actor: AdminActor) {
    const refs = await this.db.db.select({ id: garageServices.id }).from(garageServices).where(eq(garageServices.serviceId, id)).limit(1);
    if (refs.length) throw new BadRequestException('Catalog service is referenced by garage services');
    await this.db.db.delete(servicesCatalog).where(eq(servicesCatalog.id, id));
    await this.audit.record({ actorId: actor.userId, actorRole: 'ADMIN', action: 'catalog.delete', entityType: 'services_catalog', entityId: id, ipAddress: actor.ip });
    return { ok: true };
  }

  // ------------------------------------------------------------------ reviews / audit / settings

  async listReviews(filters?: { garageId?: string; rating?: number; isHidden?: boolean; search?: string; limit?: number; offset?: number }) {
    let rows = await this.db.db.select().from(reviewsTable).orderBy(sql`${reviewsTable.createdAt} DESC`);
    if (filters?.garageId) rows = rows.filter((r) => r.garageId === filters.garageId);
    if (filters?.rating !== undefined) rows = rows.filter((r) => r.rating === filters.rating);
    if (filters?.isHidden !== undefined) rows = rows.filter((r) => r.isHidden === filters.isHidden);
    if (filters?.search) {
      const s = filters.search.toLowerCase();
      rows = rows.filter((r) => (r.comment ?? '').toLowerCase().includes(s));
    }
    const limit = Math.max(1, Math.min(100, filters?.limit ?? 50));
    const offset = Math.max(0, filters?.offset ?? 0);
    return { reviews: rows.slice(offset, offset + limit), total: rows.length };
  }

  async setReviewVisibility(id: string, isHidden: boolean, actor: AdminActor) {
    const [review] = await this.db.db.select().from(reviewsTable).where(eq(reviewsTable.id, id)).limit(1);
    if (!review) throw new NotFoundException('Review not found');
    const [updated] = await this.db.db.update(reviewsTable).set({ isHidden }).where(eq(reviewsTable.id, id)).returning();
    await this.reviewsSvc.recalculateGarageRating(review.garageId).catch(() => undefined);
    await this.audit.record({ actorId: actor.userId, actorRole: 'ADMIN', action: 'review.visibility', entityType: 'review', entityId: id, metadata: { isHidden }, ipAddress: actor.ip });
    return updated;
  }

  async deleteReview(id: string, actor: AdminActor) {
    const [review] = await this.db.db.select().from(reviewsTable).where(eq(reviewsTable.id, id)).limit(1);
    if (!review) throw new NotFoundException('Review not found');
    await this.db.db.delete(reviewsTable).where(eq(reviewsTable.id, id));
    await this.reviewsSvc.recalculateGarageRating(review.garageId).catch(() => undefined);
    await this.audit.record({ actorId: actor.userId, actorRole: 'ADMIN', action: 'review.delete', entityType: 'review', entityId: id, ipAddress: actor.ip });
    return { ok: true };
  }

  async listAuditLogs(filters?: { actorId?: string; action?: string; entityType?: string; entityId?: string; dateFrom?: string; dateTo?: string; limit?: number; offset?: number }) {
    const conditions = [];
    if (filters?.actorId) conditions.push(eq(auditLogs.actorId, filters.actorId));
    if (filters?.action) conditions.push(ilike(auditLogs.action, `%${filters.action}%`));
    if (filters?.entityType) conditions.push(eq(auditLogs.entityType, filters.entityType));
    if (filters?.entityId) conditions.push(eq(auditLogs.entityId, filters.entityId));
    if (filters?.dateFrom) conditions.push(gte(auditLogs.createdAt, new Date(filters.dateFrom)));
    if (filters?.dateTo) conditions.push(lte(auditLogs.createdAt, new Date(filters.dateTo)));
    const limit = Math.max(1, Math.min(100, filters?.limit ?? 50));
    const offset = Math.max(0, filters?.offset ?? 0);
    const rows = conditions.length
      ? await this.db.db.select().from(auditLogs).where(and(...conditions)).orderBy(desc(auditLogs.createdAt)).limit(limit).offset(offset)
      : await this.db.db.select().from(auditLogs).orderBy(sql`${auditLogs.createdAt} DESC`).limit(limit).offset(offset);
    return rows;
  }

  async getSettings() {
    const rows = await this.db.db.select().from(platformSettings).catch(() => [] as Array<typeof platformSettings.$inferSelect>);
    const map: Record<string, string | null> = {};
    for (const r of rows) map[r.key] = r.value;
    return {
      defaultCommissionRate: Number(map['default_commission_rate'] ?? 10),
      requestExpiryMinutes: Number(map['request_expiry_minutes'] ?? 30),
      maintenanceBanner: map['maintenance_banner'] ?? '',
      supportPhone: map['support_phone'] ?? '',
      supportEmail: map['support_email'] ?? '',
    };
  }

  async updateSettings(dto: { defaultCommissionRate?: number; requestExpiryMinutes?: number; maintenanceBanner?: string; supportPhone?: string; supportEmail?: string }, actor: AdminActor) {
    const entries: Array<[string, string]> = [];
    if (dto.defaultCommissionRate !== undefined) entries.push(['default_commission_rate', String(dto.defaultCommissionRate)]);
    if (dto.requestExpiryMinutes !== undefined) entries.push(['request_expiry_minutes', String(dto.requestExpiryMinutes)]);
    if (dto.maintenanceBanner !== undefined) entries.push(['maintenance_banner', dto.maintenanceBanner]);
    if (dto.supportPhone !== undefined) entries.push(['support_phone', dto.supportPhone]);
    if (dto.supportEmail !== undefined) entries.push(['support_email', dto.supportEmail]);
    for (const [key, value] of entries) {
      await this.db.db.insert(platformSettings).values({ key, value }).onConflictDoUpdate({ target: platformSettings.key, set: { value, updatedAt: new Date() } });
    }
    await this.audit.record({ actorId: actor.userId, actorRole: 'ADMIN', action: 'settings.update', entityType: 'platform_settings', metadata: dto, ipAddress: actor.ip });
    return this.getSettings();
  }
}
