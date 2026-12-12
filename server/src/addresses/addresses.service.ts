import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, ne } from 'drizzle-orm';
import { DatabaseService } from '../infra/database/database.service';
import { CustomerAddress, customerAddresses } from '../infra/database/schema';
import { CreateAddressDto, UpdateAddressDto } from './dtos/address-dtos';

@Injectable()
export class AddressesService {
  constructor(private readonly db: DatabaseService) {}

  /** All saved addresses for a customer. Every query is scoped to ownership. */
  async listForCustomer(customerId: string): Promise<CustomerAddress[]> {
    return this.db.db
      .select()
      .from(customerAddresses)
      .where(eq(customerAddresses.customerId, customerId))
      .orderBy(customerAddresses.isDefault, customerAddresses.createdAt);
  }

  /** Fetch one address, enforcing ownership. */
  async findOne(customerId: string, id: string): Promise<CustomerAddress> {
    const [row] = await this.db.db
      .select()
      .from(customerAddresses)
      .where(and(eq(customerAddresses.id, id), eq(customerAddresses.customerId, customerId)))
      .limit(1);
    if (!row) throw new NotFoundException('Address not found');
    return row;
  }

  async create(customerId: string, dto: CreateAddressDto): Promise<CustomerAddress> {
    const wantsDefault = dto.isDefault ?? (await this.count(customerId)) === 0;

    return this.db.db.transaction(async (tx) => {
      if (wantsDefault) {
        await tx
          .update(customerAddresses)
          .set({ isDefault: false, updatedAt: new Date() })
          .where(eq(customerAddresses.customerId, customerId));
      }
      const [created] = await tx
        .insert(customerAddresses)
        .values({
          customerId,
          label: dto.label?.trim() || 'Home',
          recipientName: dto.recipientName?.trim() || null,
          phone: dto.phone?.trim() || null,
          addressLine1: dto.addressLine1.trim(),
          addressLine2: dto.addressLine2?.trim() || null,
          city: dto.city.trim(),
          region: dto.region?.trim() || null,
          postalCode: dto.postalCode?.trim() || null,
          country: dto.country?.trim() || 'US',
          latitude: dto.latitude ?? null,
          longitude: dto.longitude ?? null,
          deliveryInstructions: dto.deliveryInstructions?.trim() || null,
          isDefault: wantsDefault,
        })
        .returning();
      if (!created) throw new BadRequestException('Failed to create address');
      return created;
    });
  }

  async update(customerId: string, id: string, dto: UpdateAddressDto): Promise<CustomerAddress> {
    await this.findOne(customerId, id); // ownership check

    const data: Record<string, unknown> = { updatedAt: new Date() };
    if (dto.label !== undefined) data.label = dto.label.trim() || 'Home';
    if (dto.recipientName !== undefined) data.recipientName = dto.recipientName.trim() || null;
    if (dto.phone !== undefined) data.phone = dto.phone.trim() || null;
    if (dto.addressLine1 !== undefined) data.addressLine1 = dto.addressLine1.trim();
    if (dto.addressLine2 !== undefined) data.addressLine2 = dto.addressLine2.trim() || null;
    if (dto.city !== undefined) data.city = dto.city.trim();
    if (dto.region !== undefined) data.region = dto.region.trim() || null;
    if (dto.postalCode !== undefined) data.postalCode = dto.postalCode.trim() || null;
    if (dto.country !== undefined) data.country = dto.country.trim() || 'US';
    if (dto.latitude !== undefined) data.latitude = dto.latitude;
    if (dto.longitude !== undefined) data.longitude = dto.longitude;
    if (dto.deliveryInstructions !== undefined) data.deliveryInstructions = dto.deliveryInstructions.trim() || null;

    const wantsDefault = dto.isDefault;
    return this.db.db.transaction(async (tx) => {
      if (wantsDefault === true) {
        await tx
          .update(customerAddresses)
          .set({ isDefault: false, updatedAt: new Date() })
          .where(and(eq(customerAddresses.customerId, customerId), ne(customerAddresses.id, id)));
        data.isDefault = true;
      } else if (wantsDefault === false) {
        data.isDefault = false;
      }
      const [updated] = await tx
        .update(customerAddresses)
        .set(data)
        .where(and(eq(customerAddresses.id, id), eq(customerAddresses.customerId, customerId)))
        .returning();
      if (!updated) throw new NotFoundException('Address not found');
      return updated;
    });
  }

  async remove(customerId: string, id: string): Promise<void> {
    const existing = await this.findOne(customerId, id); // ownership check
    await this.db.db
      .delete(customerAddresses)
      .where(and(eq(customerAddresses.id, id), eq(customerAddresses.customerId, customerId)));
    // If we removed the default, promote the oldest remaining address.
    if (existing.isDefault) {
      const [next] = await this.db.db
        .select()
        .from(customerAddresses)
        .where(eq(customerAddresses.customerId, customerId))
        .orderBy(customerAddresses.createdAt)
        .limit(1);
      if (next) {
        await this.db.db
          .update(customerAddresses)
          .set({ isDefault: true, updatedAt: new Date() })
          .where(and(eq(customerAddresses.id, next.id), eq(customerAddresses.customerId, customerId)));
      }
    }
  }

  /** Mark one address as the customer's default. */
  async setDefault(customerId: string, id: string): Promise<CustomerAddress> {
    await this.findOne(customerId, id); // ownership check
    return this.db.db.transaction(async (tx) => {
      await tx
        .update(customerAddresses)
        .set({ isDefault: false, updatedAt: new Date() })
        .where(and(eq(customerAddresses.customerId, customerId), ne(customerAddresses.id, id)));
      const [updated] = await tx
        .update(customerAddresses)
        .set({ isDefault: true, updatedAt: new Date() })
        .where(and(eq(customerAddresses.id, id), eq(customerAddresses.customerId, customerId)))
        .returning();
      if (!updated) throw new NotFoundException('Address not found');
      return updated;
    });
  }

  private async count(customerId: string): Promise<number> {
    const rows = await this.db.db
      .select({ id: customerAddresses.id })
      .from(customerAddresses)
      .where(eq(customerAddresses.customerId, customerId));
    return rows.length;
  }
}
