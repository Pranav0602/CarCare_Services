import { Injectable, BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../infra/database/database.service';
import { and, eq } from 'drizzle-orm';
import { garageServices, servicesCatalog, garages as garagesTable, GarageService, ServiceCatalog } from '../infra/database/schema';

export interface ServiceActor {
  userId: string;
  role?: string;
}

export interface CreateGarageServiceDto {
  name: string;
  serviceId?: string;
  category?: string;
  basePrice?: number;
  estimatedDurationMins?: number;
  isAvailable?: boolean;
  iconUrl?: string;
}

export interface UpdateGarageServiceDto {
  name?: string;
  category?: string;
  basePrice?: number;
  estimatedDurationMins?: number;
  isAvailable?: boolean;
  iconUrl?: string;
}

@Injectable()
export class ServicesService {
  constructor(private readonly db: DatabaseService) {}

  async listCatalog(): Promise<ServiceCatalog[]> {
    return this.db.db.select().from(servicesCatalog).orderBy(servicesCatalog.name);
  }

  async listForGarage(garageId: string): Promise<GarageService[]> {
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

  async getOrCreateCatalogService(dto: { name: string; category?: string; iconUrl?: string }): Promise<ServiceCatalog> {
    const trimmed = dto.name.trim();
    if (!trimmed) throw new BadRequestException('Service name is required');
    const existing = await this.db.db
      .select()
      .from(servicesCatalog)
      .where(eq(servicesCatalog.name, trimmed))
      .limit(1);
    if (existing[0]) {
      const updateData: Partial<ServiceCatalog> = {};
      if (dto.category !== undefined) updateData.category = dto.category;
      if (dto.iconUrl !== undefined) updateData.iconUrl = dto.iconUrl;
      if (Object.keys(updateData).length) {
        await this.db.db.update(servicesCatalog).set(updateData).where(eq(servicesCatalog.id, existing[0].id));
      }
      return existing[0];
    }
    const [created] = await this.db.db
      .insert(servicesCatalog)
      .values({ name: trimmed, category: dto.category, iconUrl: dto.iconUrl })
      .returning();
    return created as ServiceCatalog;
  }

  async assertGarageOwner(garageId: string, actor?: ServiceActor): Promise<void> {
    if (!actor) return;
    if (actor.role === 'ADMIN') return;
    const [garage] = await this.db.db.select({ ownerId: garagesTable.ownerId }).from(garagesTable).where(eq(garagesTable.id, garageId)).limit(1);
    if (!garage) throw new NotFoundException('Garage not found');
    if (garage.ownerId !== actor.userId) throw new ForbiddenException('Not the garage owner');
  }

  async createService(garageId: string, dto: CreateGarageServiceDto, actor?: ServiceActor): Promise<GarageService> {
    await this.assertGarageOwner(garageId, actor);
    let catalog: ServiceCatalog;
    if (dto.serviceId) {
      const [existing] = await this.db.db.select().from(servicesCatalog).where(eq(servicesCatalog.id, dto.serviceId)).limit(1);
      if (!existing) throw new NotFoundException('Catalog service not found');
      catalog = existing;
    } else {
      catalog = await this.getOrCreateCatalogService(dto);
    }
    const [created] = await this.db.db
      .insert(garageServices)
      .values({
        garageId,
        serviceId: catalog.id,
        basePrice: dto.basePrice !== undefined ? String(dto.basePrice) : undefined,
        estimatedDurationMins: dto.estimatedDurationMins,
        isAvailable: dto.isAvailable ?? true,
      })
      .returning();
    if (!created) throw new BadRequestException('Failed to create service for garage');
    return created as GarageService;
  }

  async updateService(garageId: string, serviceId: string, dto: UpdateGarageServiceDto, actor?: ServiceActor): Promise<GarageService> {
    await this.assertGarageOwner(garageId, actor);
    const [updated] = await this.db.db
      .update(garageServices)
      .set({
        ...(dto.basePrice !== undefined ? { basePrice: String(dto.basePrice) } : {}),
        ...(dto.estimatedDurationMins !== undefined ? { estimatedDurationMins: dto.estimatedDurationMins } : {}),
        ...(dto.isAvailable !== undefined ? { isAvailable: dto.isAvailable } : {}),
      })
      .where(and(eq(garageServices.garageId, garageId), eq(garageServices.serviceId, serviceId)))
      .returning();
    if (!updated) throw new BadRequestException('Service not found for garage');
    if (dto.name || dto.category || dto.iconUrl) {
      const catalogUpdate: Partial<ServiceCatalog> = {};
      if (dto.name) catalogUpdate.name = dto.name.trim();
      if (dto.category) catalogUpdate.category = dto.category;
      if (dto.iconUrl) catalogUpdate.iconUrl = dto.iconUrl;
      await this.db.db.update(servicesCatalog).set(catalogUpdate).where(eq(servicesCatalog.id, serviceId));
    }
    return updated as GarageService;
  }

  async deleteService(garageId: string, serviceId: string, actor?: ServiceActor): Promise<void> {
    await this.assertGarageOwner(garageId, actor);
    await this.db.db
      .delete(garageServices)
      .where(and(eq(garageServices.garageId, garageId), eq(garageServices.serviceId, serviceId)));
  }
}
