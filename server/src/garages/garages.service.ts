import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { DatabaseService } from '../infra/database/database.service';
import { and, eq, sql } from 'drizzle-orm';
import {
  garages,
  garageServices,
  servicesCatalog,
  Garage,
  GarageService,
  ServiceCatalog,
} from '../infra/database/schema';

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

  async createGarage(ownerId: string, dto: { name: string; description?: string; phone?: string; address?: string; latitude?: number; longitude?: number; operatingHours?: unknown; isVerified?: boolean }): Promise<Garage> {
    const [garage] = await this.db.db
      .insert(garages)
      .values({
        ownerId,
        name: dto.name,
        description: dto.description,
        phone: dto.phone,
        address: dto.address,
        latitude: dto.latitude,
        longitude: dto.longitude,
        operatingHours: dto.operatingHours as Garage['operatingHours'],
        isVerified: dto.isVerified ?? false,
      })
      .returning();
    if (!garage) throw new BadRequestException('Failed to create garage');
    return garage;
  }

  async updateGarage(garageId: string, dto: Partial<Garage>): Promise<Garage> {
    const [garage] = await this.db.db
      .update(garages)
      .set({ ...dto, updatedAt: new Date() } as Partial<Garage>)
      .where(eq(garages.id, garageId))
      .returning();
    if (!garage) throw new NotFoundException('Garage not found');
    return garage;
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
