import { Injectable, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { DatabaseService } from '../infra/database/database.service';
import { and, eq, sql } from 'drizzle-orm';
import {
  garages,
  garageServices,
  servicesCatalog,
  Garage,
  GarageService,
  ServiceCatalog,
  serviceRequests,
  serviceMessages,
  quotes,
  reviews,
  Quote,
} from '../infra/database/schema';

/** Coordinates must arrive as a valid pair (or both absent) within geographic range. */
export function assertCoordinatePair(latitude: unknown, longitude: unknown): void {
  const hasLat = latitude !== undefined && latitude !== null;
  const hasLng = longitude !== undefined && longitude !== null;
  if (hasLat !== hasLng) throw new BadRequestException('latitude and longitude must be provided together');
  if (!hasLat) return;
  const lat = Number(latitude);
  const lng = Number(longitude);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) throw new BadRequestException('latitude must be between -90 and 90');
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) throw new BadRequestException('longitude must be between -180 and 180');
}

export interface SearchGaragesDto {
  latitude: number;
  longitude: number;
  radiusMeters?: number;
  limit?: number;
  offset?: number;
  category?: string;
  serviceId?: string;
  minRating?: number;
  available?: boolean;
}

@Injectable()
export class GaragesService {
  private spatialAvailable?: Promise<boolean>;

  constructor(private readonly db: DatabaseService) {}

  /** PostGIS point from (lng, lat) */
  private point(lng: number, lat: number) {
    return sql`ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography`;
  }

  /** True when the `garages.location` geography column exists (PostGIS installed). */
  private isSpatialAvailable(): Promise<boolean> {
    if (!this.spatialAvailable) {
      this.spatialAvailable = this.db.db
        .select({
          available: sql<boolean>`EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'garages' AND column_name = 'location')`,
        })
        .from(garages)
        .limit(1)
        .then((rows) => Boolean(rows[0]?.available));
    }
    return this.spatialAvailable;
  }

  async searchNearby(dto: SearchGaragesDto): Promise<NearbyGarage[]> {
    if (await this.isSpatialAvailable()) return this.searchNearbySpatial(dto);
    return this.searchNearbyFallback(dto);
  }

  /** Haversine fallback for servers without PostGIS (uses the latitude/longitude columns). */
  private async searchNearbyFallback(dto: SearchGaragesDto): Promise<NearbyGarage[]> {
    const radius = Math.max(1, Math.min(50000, Math.round(dto.radiusMeters ?? 5000)));
    const limit = Math.max(1, Math.min(100, Math.round(dto.limit ?? 20)));
    const offset = Math.max(0, Math.round(dto.offset ?? 0));
    const lat = dto.latitude;
    const lng = dto.longitude;

    const conditions = [
      eq(garages.isVerified, true),
      sql`${garages.latitude} IS NOT NULL`,
      sql`${garages.longitude} IS NOT NULL`,
    ];
    if (dto.minRating) conditions.push(sql`COALESCE(${garages.ratingAvg}, 0) >= ${Number(dto.minRating)}`);

    if (dto.category || dto.serviceId || dto.available === true) {
      const parts: ReturnType<typeof and>[] = [];
      if (dto.serviceId) parts.push(sql`gs.service_id = ${dto.serviceId}`);
      if (dto.category) parts.push(sql`lower(sc.category) = ${dto.category.toLowerCase()}`);
      if (dto.available === true) parts.push(sql`gs.is_available`);
      const inner = parts.length ? and(...parts) : sql`gs.garage_id = garages.id`;
      conditions.push(sql`EXISTS (SELECT 1 FROM garage_services gs JOIN services_catalog sc ON sc.id = gs.service_id WHERE gs.garage_id = garages.id AND ${inner})`);
    }

    // ~111320 m per degree (approximation; fine for radius <= 25 km)
    const distanceExpr = sql<number>`sqrt(power(abs(${garages.latitude} - ${lat}) * 111320.0, 2) + power(abs(${garages.longitude} - ${lng}) * 111320.0 * cos(radians(${lat})), 2))`;
    conditions.push(sql`${distanceExpr} <= ${radius}`);

    const rows = await this.db.db
      .select({
        id: garages.id,
        name: garages.name,
        description: garages.description,
        address: garages.address,
        phone: garages.phone,
        ratingAvg: garages.ratingAvg,
        totalReviews: garages.totalReviews,
        isVerified: garages.isVerified,
        latitude: garages.latitude,
        longitude: garages.longitude,
        fulfillmentType: garages.fulfillmentType,
        distanceMeters: distanceExpr,
      })
      .from(garages)
      .where(and(...conditions))
      .orderBy(distanceExpr)
      .limit(limit)
      .offset(offset);

    return (await Promise.all(
      rows.map(async (row) => ({ ...row, services: await this.listGarageServices(row.id) })),
    )) as NearbyGarage[];
  }

  private async searchNearbySpatial(dto: SearchGaragesDto): Promise<NearbyGarage[]> {
    const radius = Math.max(1, Math.min(50000, Math.round(dto.radiusMeters ?? 5000)));
    const limit = Math.max(1, Math.min(100, Math.round(dto.limit ?? 20)));
    const offset = Math.max(0, Math.round(dto.offset ?? 0));
    const point = this.point(dto.longitude, dto.latitude);

    const conditions = [
      eq(garages.isVerified, true),
      sql`ST_DWithin(${garages.location}, ${point}, ${radius})`,
    ];
    if (dto.minRating) conditions.push(sql`COALESCE(${garages.ratingAvg}, 0) >= ${Number(dto.minRating)}`);

    if (dto.category || dto.serviceId || dto.available === true) {
      const parts: ReturnType<typeof and>[] = [];
      if (dto.serviceId) parts.push(sql`gs.service_id = ${dto.serviceId}`);
      if (dto.category) parts.push(sql`lower(sc.category) = ${dto.category.toLowerCase()}`);
      if (dto.available === true) parts.push(sql`gs.is_available`);
      const inner = parts.length ? and(...parts) : sql`gs.garage_id = garages.id`;
      conditions.push(
        sql`EXISTS (SELECT 1 FROM garage_services gs JOIN services_catalog sc ON sc.id = gs.service_id WHERE gs.garage_id = garages.id AND ${inner})`,
      );
    }

    const rows = await this.db.db
      .select({
        id: garages.id,
        name: garages.name,
        description: garages.description,
        address: garages.address,
        phone: garages.phone,
        ratingAvg: garages.ratingAvg,
        totalReviews: garages.totalReviews,
        isVerified: garages.isVerified,
        latitude: garages.latitude,
        longitude: garages.longitude,
        fulfillmentType: garages.fulfillmentType,
        distanceMeters: sql<number>`ST_Distance(${garages.location}, ${point})`,
      })
      .from(garages)
      .where(and(...conditions))
      .orderBy(sql`ST_Distance(${garages.location}, ${point})`)
      .limit(limit)
      .offset(offset);

    // Attach the garage's services for the map/list carousel.
    const enriched = await Promise.all(
      rows.map(async (row) => ({ ...row, services: await this.listGarageServices(row.id) })),
    );
    return enriched as NearbyGarage[];
  }

  async listGarages(filters?: { limit?: number; offset?: number; isVerified?: boolean }): Promise<Garage[]> {
    const limit = Math.max(1, Math.min(100, filters?.limit ?? 20));
    const offset = Math.max(0, filters?.offset ?? 0);
    return this.db.db
      .select()
      .from(garages)
      .where(filters?.isVerified === false ? eq(garages.isVerified, false) : eq(garages.isVerified, true))
      .limit(limit)
      .offset(offset);
  }

  async findById(garageId: string): Promise<Garage> {
    const [garage] = await this.db.db.select().from(garages).where(eq(garages.id, garageId)).limit(1);
    if (!garage) throw new NotFoundException('Garage not found');
    return garage;
  }

  async getGarageWithServices(garageId: string): Promise<{ garage: Garage; services: GarageService[] }> {
    await this.findById(garageId);
    const services = await this.listGarageServices(garageId);
    const [garage] = await this.db.db.select().from(garages).where(eq(garages.id, garageId)).limit(1);
    return { garage: garage as Garage, services };
  }

  async listGarageServices(garageId: string): Promise<GarageService[]> {
    return this.db.db
      .select({
        id: garageServices.id,
        garageId: garageServices.garageId,
        serviceId: garageServices.serviceId,
        name: servicesCatalog.name,
        category: servicesCatalog.category,
        iconUrl: servicesCatalog.iconUrl,
        basePrice: garageServices.basePrice,
        estimatedDurationMins: garageServices.estimatedDurationMins,
        isAvailable: garageServices.isAvailable,
        createdAt: garageServices.createdAt,
      })
      .from(garageServices)
      .innerJoin(servicesCatalog, eq(garageServices.serviceId, servicesCatalog.id))
      .where(eq(garageServices.garageId, garageId))
      .orderBy(servicesCatalog.name);
  }

  async createGarage(ownerId: string, dto: Record<string, unknown>): Promise<Garage> {
    // Owners can NEVER self-verify: strip verification/commission/rating fields.
    const allowed = ['name', 'description', 'phone', 'address', 'latitude', 'longitude', 'operatingHours', 'fulfillmentType', 'serviceRadiusKm', 'city', 'coverImageUrl', 'galleryUrls', 'verificationDocs', 'businessLicenseUrl', 'isAcceptingOrders'] as const;
    const clean: Record<string, unknown> = {};
    for (const k of allowed) if (dto[k] !== undefined) clean[k] = dto[k];
    if (typeof clean.name !== 'string' || !clean.name.trim()) throw new BadRequestException('name is required');
    assertCoordinatePair(clean.latitude, clean.longitude);
    const [garage] = await this.db.db
      .insert(garages)
      .values({
        ownerId,
        name: clean.name as string,
        description: (clean.description as string) ?? undefined,
        phone: (clean.phone as string) ?? undefined,
        address: (clean.address as string) ?? undefined,
        latitude: clean.latitude as number | undefined,
        longitude: clean.longitude as number | undefined,
        operatingHours: clean.operatingHours as Garage['operatingHours'],
        fulfillmentType: (clean.fulfillmentType as string) ?? 'GARAGE_DROPOFF',
        serviceRadiusKm: (clean.serviceRadiusKm as number) ?? 10,
        city: (clean.city as string) ?? undefined,
        coverImageUrl: (clean.coverImageUrl as string) ?? undefined,
        galleryUrls: (clean.galleryUrls as string[]) ?? undefined,
        verificationDocs: (clean.verificationDocs as string[]) ?? undefined,
        businessLicenseUrl: (clean.businessLicenseUrl as string) ?? undefined,
        isAcceptingOrders: (clean.isAcceptingOrders as boolean) ?? true,
        isVerified: false,
        verificationStatus: 'PENDING',
      })
      .returning();
    if (!garage) throw new BadRequestException('Failed to create garage');
    return garage;
  }

  async updateGarage(garageId: string, dto: Partial<Garage>): Promise<Garage> {
    // Strip server-controlled fields so owners cannot self-verify / forge ratings or commission.
    const { isVerified: _iv, verificationStatus: _vs, verifiedBy: _vb, verifiedAt: _va, commissionRate: _cr, ratingAvg: _ra, totalReviews: _tr, ownerId: _oid, rejectionReason: _rr, ...rest } = dto as Partial<Garage> & Record<string, unknown>;
    void _iv; void _vs; void _vb; void _va; void _cr; void _ra; void _tr; void _oid; void _rr;
    // Coordinate updates must be a valid pair in a single request.
    if (rest.latitude !== undefined || rest.longitude !== undefined) {
      assertCoordinatePair(rest.latitude, rest.longitude);
    }
    const [garage] = await this.db.db
      .update(garages)
      .set({ ...(rest as Partial<Garage>), updatedAt: new Date() })
      .where(eq(garages.id, garageId))
      .returning();
    if (!garage) throw new NotFoundException('Garage not found');
    return garage;
  }

  async listMine(ownerId: string): Promise<Garage[]> {
    return this.db.db.select().from(garages).where(eq(garages.ownerId, ownerId)).orderBy(sql`${garages.createdAt} DESC`);
  }

  async assertGarageAccess(garage: Garage, userId: string, role?: string): Promise<void> {
    if (role === 'ADMIN') return;
    if (!garage.ownerId || garage.ownerId !== userId) throw new ForbiddenException('Not the garage owner');
  }

  async submitVerification(garageId: string, userId: string, role: string | undefined, dto: { verificationDocs?: string[]; businessLicenseUrl?: string }): Promise<Garage> {
    const garage = await this.findById(garageId);
    await this.assertGarageAccess(garage, userId, role);
    if (garage.verificationStatus === 'APPROVED') throw new BadRequestException('Garage is already approved');
    const [updated] = await this.db.db
      .update(garages)
      .set({
        verificationStatus: 'PENDING',
        rejectionReason: null,
        ...(dto.verificationDocs?.length ? { verificationDocs: dto.verificationDocs } : {}),
        ...(dto.businessLicenseUrl ? { businessLicenseUrl: dto.businessLicenseUrl } : {}),
        updatedAt: new Date(),
      })
      .where(eq(garages.id, garageId))
      .returning();
    return updated as Garage;
  }

  async getDashboard(garageId: string, userId: string, role?: string) {
    const garage = await this.findById(garageId);
    await this.assertGarageAccess(garage, userId, role);
    const reqs = await this.db.db
      .select({ status: serviceRequests.status, totalAmount: serviceRequests.totalAmount, commissionAmount: serviceRequests.commissionAmount, payoutStatus: serviceRequests.payoutStatus, scheduleDate: serviceRequests.scheduleDate })
      .from(serviceRequests)
      .where(eq(serviceRequests.garageId, garageId));
    const counts: Record<string, number> = {};
    let gross = 0;
    let commission = 0;
    const payoutBreakdown: Record<string, number> = {};
    const commissionRate = Number(garage.commissionRate ?? 10);
    const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0);
    let todayJobs = 0;
    for (const r of reqs) {
      counts[r.status] = (counts[r.status] ?? 0) + 1;
      payoutBreakdown[r.payoutStatus ?? 'UNSETTLED'] = (payoutBreakdown[r.payoutStatus ?? 'UNSETTLED'] ?? 0) + 1;
      if (r.scheduleDate && new Date(r.scheduleDate) >= startOfToday) todayJobs++;
      if (r.status === 'COMPLETED') {
        const amt = Number(r.totalAmount ?? 0);
        gross += amt;
        commission += r.commissionAmount ? Number(r.commissionAmount) : (amt * commissionRate) / 100;
      }
    }
    let unread = 0;
    try {
      const msgs = await this.db.db.select({ id: serviceMessages.id }).from(serviceMessages)
        .where(sql`${serviceMessages.serviceRequestId} IN (SELECT id FROM service_requests WHERE garage_id = ${garageId}) AND ${serviceMessages.senderRole} = 'CUSTOMER' AND ${serviceMessages.isRead} = false`);
      unread = msgs.length;
    } catch { unread = 0; }
    let ratingAvg: string | null = garage.ratingAvg ?? null;
    try {
      const [agg] = await this.db.db.select({ avg: sql<number>`COALESCE(AVG(rating),0)`, count: sql<number>`COUNT(*)` }).from(reviews).where(eq(reviews.garageId, garageId));
      void agg;
    } catch { /* keep stored rating */ }
    const [latestQuote] = await this.db.db.select().from(quotes).where(eq(quotes.garageId, garageId)).orderBy(sql`${quotes.createdAt} DESC`).limit(1).catch(() => [] as Quote[]);
    void latestQuote;
    return {
      garageId,
      garage,
      counts: {
        PENDING: counts['PENDING'] ?? 0,
        QUOTED: counts['QUOTED'] ?? 0,
        ACCEPTED: counts['ACCEPTED'] ?? 0,
        IN_PROGRESS: counts['IN_PROGRESS'] ?? 0,
        READY: counts['READY'] ?? 0,
        COMPLETED: counts['COMPLETED'] ?? 0,
        CANCELLED: counts['CANCELLED'] ?? 0,
      },
      todayJobs,
      unreadMessages: unread,
      averageRating: ratingAvg,
      totalReviews: garage.totalReviews,
      grossRevenue: gross,
      platformCommission: Math.round(commission * 100) / 100,
      netEarnings: Math.round((gross - commission) * 100) / 100,
      commissionRate,
      payoutBreakdown,
    };
  }
}

export type NearbyGarage = {
  id: string;
  name: string;
  description: string | null;
  address: string | null;
  phone: string | null;
  ratingAvg: string | null;
  totalReviews: number;
  isVerified: boolean;
  latitude: number | null;
  longitude: number | null;
  fulfillmentType?: string;
  distanceMeters: number;
  services: GarageService[];
};
