import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { IsEmail, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { DatabaseService } from '../infra/database/database.service';
import { RedisService } from '../infra/redis/redis.service';
import { eq } from 'drizzle-orm';
import { CustomerAddress, User, users as usersTable } from '../infra/database/schema';
import { isOnboardingComplete } from '../auth/auth.service';
import { AddressesService } from '../addresses/addresses.service';

export class UpdateProfileDto {
  @IsOptional()
  @IsString()
  @MinLength(1, { message: 'fullName must not be empty' })
  @MaxLength(255)
  fullName?: string;

  @IsOptional()
  @IsEmail({}, { message: 'email must be a valid email address' })
  @MaxLength(255)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  avatarUrl?: string;
}

/** Customer profile shape returned to the client. */
export interface CustomerProfile extends Omit<User, 'passwordHash'> {
  onboardingComplete: boolean;
  /** Saved addresses (empty array when none). */
  addresses?: CustomerAddress[];
}

@Injectable()
export class CustomersService {
  constructor(
    private readonly db: DatabaseService,
    private readonly redis: RedisService,
    private readonly addresses: AddressesService,
  ) {}

  async findById(userId: string): Promise<User> {
    const [user] = await this.db.db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  /** Public profile without secrets, plus server-derived onboarding completeness. */
  async getProfile(userId: string): Promise<CustomerProfile> {
    const user = await this.findById(userId);
    const { passwordHash: _passwordHash, ...safe } = user;
    const addresses = await this.addresses.listForCustomer(userId);
    return { ...safe, onboardingComplete: isOnboardingComplete(user), addresses };
  }

  async updateProfile(userId: string, updates: UpdateProfileDto): Promise<CustomerProfile> {
    const data: Record<string, unknown> = { updatedAt: new Date() };
    if (updates.fullName !== undefined) {
      const fullName = updates.fullName.trim();
      if (fullName.length === 0) throw new BadRequestException('fullName must not be empty');
      data.fullName = fullName;
    }
    if (updates.email !== undefined) data.email = updates.email?.trim() || null;
    if (updates.avatarUrl !== undefined) data.avatarUrl = updates.avatarUrl?.trim() || null;
    if (Object.keys(data).length === 1) throw new BadRequestException('No profile fields provided');
    const [updated] = await this.db.db
      .update(usersTable)
      .set(data)
      .where(eq(usersTable.id, userId))
      .returning();
    if (!updated) throw new NotFoundException('User not found');
    const { passwordHash: _passwordHash, ...safe } = updated;
    return { ...safe, onboardingComplete: isOnboardingComplete(updated) };
  }

  async registerPushToken(userId: string, deviceToken: string): Promise<void> {
    if (!deviceToken || deviceToken.length < 5) throw new BadRequestException('Invalid device token');
    await this.redis.sadd(`auth:pushtokens:${userId}`, deviceToken);
  }

  async getPushTokens(userId: string): Promise<string[]> {
    return this.redis.smembers(`auth:pushtokens:${userId}`);
  }
}
