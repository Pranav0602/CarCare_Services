import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { DatabaseService } from '../infra/database/database.service';
import { RedisService } from '../infra/redis/redis.service';
import { eq } from 'drizzle-orm';
import { User, users as usersTable } from '../infra/database/schema';

export interface UpdateProfileDto {
  fullName?: string;
  email?: string;
  avatarUrl?: string;
}

@Injectable()
export class CustomersService {
  constructor(
    private readonly db: DatabaseService,
    private readonly redis: RedisService,
  ) {}

  async findById(userId: string): Promise<User> {
    const [user] = await this.db.db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async updateProfile(userId: string, updates: UpdateProfileDto): Promise<User> {
    const data: Record<string, unknown> = { updatedAt: new Date() };
    if (updates.fullName !== undefined) data.fullName = updates.fullName;
    if (updates.email !== undefined) data.email = updates.email;
    if (updates.avatarUrl !== undefined) data.avatarUrl = updates.avatarUrl;
    if (Object.keys(data).length === 1) throw new BadRequestException('No profile fields provided');
    const [updated] = await this.db.db
      .update(usersTable)
      .set(data)
      .where(eq(usersTable.id, userId))
      .returning();
    return updated as User;
  }

  async registerPushToken(userId: string, deviceToken: string): Promise<void> {
    if (!deviceToken || deviceToken.length < 5) throw new BadRequestException('Invalid device token');
    await this.redis.sadd(`auth:pushtokens:${userId}`, deviceToken);
  }

  async getPushTokens(userId: string): Promise<string[]> {
    return this.redis.smembers(`auth:pushtokens:${userId}`);
  }
}
