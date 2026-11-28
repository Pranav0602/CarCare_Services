import { Injectable, NotFoundException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DatabaseService } from '../infra/database/database.service';
import { Vehicle, vehicles as vehiclesTable } from '../infra/database/schema';

export interface CreateVehicleDto {
  make?: string;
  model?: string;
  year?: number;
  licensePlate?: string;
  fuelType?: string;
  vin?: string;
  mileage?: number;
}

@Injectable()
export class VehiclesService {
  constructor(private readonly db: DatabaseService) {}

  async findAllByCustomer(userId: string): Promise<Vehicle[]> {
    return this.db.db
      .select()
      .from(vehiclesTable)
      .where(eq(vehiclesTable.userId, userId))
      .orderBy(vehiclesTable.createdAt);
  }

  async findById(id: string, userId: string): Promise<Vehicle> {
    const [vehicle] = await this.db.db.select().from(vehiclesTable).where(eq(vehiclesTable.id, id)).limit(1);
    if (!vehicle || vehicle.userId !== userId) throw new NotFoundException('Vehicle not found');
    return vehicle;
  }

  async create(userId: string, dto: CreateVehicleDto): Promise<Vehicle> {
    const [vehicle] = await this.db.db
      .insert(vehiclesTable)
      .values({
        userId,
        make: dto.make?.trim() || undefined,
        model: dto.model?.trim() || undefined,
        year: dto.year,
        licensePlate: dto.licensePlate?.trim() || undefined,
        fuelType: dto.fuelType?.trim() || undefined,
        vin: dto.vin?.trim() || undefined,
        mileage: dto.mileage ?? 0,
      })
      .returning();
    if (!vehicle) throw new NotFoundException('Failed to create vehicle');
    return vehicle;
  }

  async update(id: string, userId: string, dto: Partial<CreateVehicleDto>): Promise<Vehicle> {
    const [vehicle] = await this.db.db.select().from(vehiclesTable).where(eq(vehiclesTable.id, id)).limit(1);
    if (!vehicle || vehicle.userId !== userId) throw new NotFoundException('Vehicle not found');
    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (dto.make !== undefined) updates.make = dto.make?.trim() || undefined;
    if (dto.model !== undefined) updates.model = dto.model?.trim() || undefined;
    if (dto.year !== undefined) updates.year = dto.year;
    if (dto.licensePlate !== undefined) updates.licensePlate = dto.licensePlate?.trim() || undefined;
    if (dto.fuelType !== undefined) updates.fuelType = dto.fuelType?.trim() || undefined;
    if (dto.vin !== undefined) updates.vin = dto.vin?.trim() || undefined;
    if (dto.mileage !== undefined) updates.mileage = dto.mileage;
    const [updated] = await this.db.db
      .update(vehiclesTable)
      .set(updates)
      .where(eq(vehiclesTable.id, id))
      .returning();
    return updated as Vehicle;
  }

  async delete(id: string, userId: string): Promise<void> {
    const [vehicle] = await this.db.db.select().from(vehiclesTable).where(eq(vehiclesTable.id, id)).limit(1);
    if (!vehicle || vehicle.userId !== userId) throw new NotFoundException('Vehicle not found');
    await this.db.db.delete(vehiclesTable).where(eq(vehiclesTable.id, id));
  }
}
