import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RedisService } from '../redis/redis.service';
import { DatabaseService } from '../database/database.service';
import { eq } from 'drizzle-orm';
import { users as usersTable, serviceRequests } from '../database/schema';

/**
 * Sends push notifications via the official Exponent Push HTTP API (v2).
 * Docs: https://docs.expo.dev/push-notifications/sending/
 */
@Injectable()
export class PushNotificationService {
  private readonly projectId: string;
  private readonly logger = new Logger(PushNotificationService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly redis: RedisService,
    private readonly db: DatabaseService,
  ) {
    this.projectId = this.config.get('EXPO_PUSH_PROJECT_ID', '');
  }

  private async getTokensForUser(userId: string): Promise<string[]> {
    const members = await this.redis.smembers(`auth:pushtokens:${userId}`);
    return [...new Set(members.filter(Boolean))];
  }

  private async findUserByPhone(phone: string) {
    const [row] = await this.db.db.select().from(usersTable).where(eq(usersTable.phone, phone)).limit(1);
    return row ?? null;
  }

  private async getUserIdFromPushEvent(userId?: string, phone?: string): Promise<string | null> {
    if (userId) return userId;
    if (phone) {
      const user = await this.findUserByPhone(phone);
      return user ? user.id : null;
    }
    return null;
  }

  /**
   * Push an OTP code to a phone number (used for authentication flows).
   */
  async sendOtpByPhone(phone: string, code: string) {
    await this.push({
      phone,
      title: 'Car Care',
      body: `Your verification code: ${code}`,
    });
  }

  async push(payload: {
    userId?: string;
    phone?: string;
    title: string;
    body: string;
    data?: Record<string, unknown>;
  }) {
    const userId = await this.getUserIdFromPushEvent(payload.userId, payload.phone);
    if (!userId) {
      this.logger.warn('Push notification skipped: no user found');
      return false;
    }
    const tokens = await this.getTokensForUser(userId);
    if (!tokens.length) {
      this.logger.warn(`Push notification skipped for ${userId}: no registered device tokens`);
      return false;
    }
    const messages = tokens.map((to) => ({
      to,
      title: payload.title,
      body: payload.body,
      sound: 'default',
      ...(payload.data ? { data: payload.data } : {}),
      ...(this.projectId ? { channelId: `car-care-${this.projectId}` } : {}),
    }));

    try {
      const res = await fetch('https://exp.host/api/v2/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages }),
      });
      if (!res.ok) this.logger.warn(`Expo Push API returned ${res.status}`);
      return res.ok;
    } catch (err) {
      this.logger.error(`Expo Push failed: ${(err as Error).message}`);
      return false;
    }
  }

  async sendToServiceRequests(garageId: string, title: string, body: string) {
    const requests = await this.db.db
      .select({ customerId: serviceRequests.customerId })
      .from(serviceRequests)
      .where(eq(serviceRequests.garageId, garageId));
    for (const r of requests) {
      await this.push({ userId: r.customerId, title, body });
    }
  }

  async sendToUser(userId: string, title: string, body: string, data?: Record<string, unknown>) {
    return this.push({ userId, title, body, data });
  }
}

export { PushNotificationService as PushService };
