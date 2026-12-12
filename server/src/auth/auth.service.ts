import { BadRequestException, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { sign, verify as verifyToken } from 'jsonwebtoken';
import { randomInt, randomUUID, timingSafeEqual } from 'crypto';
import bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { DatabaseService } from '../infra/database/database.service';
import { RedisService } from '../infra/redis/redis.service';
import { QueueService, withTimeout } from '../infra/queues/queue.service';
import { PushNotificationService } from '../infra/queues/push-notification.service';
import { TwilioClientService } from '../infra/queues/twilio-client.service';
import { User, users as usersTable } from '../infra/database/schema';
import { normalizePhone } from '../common/utils/phone';

export interface JwtPayload {
  sub: string;
  role: string;
  iat: number;
  exp: number;
  jti?: string;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  userId: string;
  role: string;
  accessTokenExpiresAt: string;
  refreshTokenExpiresAt: string;
  /** True when this verification created a brand-new account (no prior user row). */
  isNewUser: boolean;
  /** Server-derived onboarding completeness (see `isOnboardingComplete`). */
  onboardingComplete: boolean;
  /** Full display name currently stored on the account ('' when unset). */
  fullName: string;
  /** Verified phone number in canonical E.164 (`+91XXXXXXXXXX`) form. */
  phone: string;
}

const ROLES = ['CUSTOMER', 'GARAGE_OWNER', 'ADMIN'] as const;

/**
 * Server-side onboarding completeness rule (backward compatible).
 *
 * A customer has completed required onboarding when they have a non-empty
 * display name. Existing customers created before onboarding existed who
 * already have a name are NOT forced through onboarding; accounts created with
 * an empty name (`fullName: ''`) are considered incomplete and resume setup.
 * Vehicle and saved-address setup is optional and does not gate completeness.
 */
export function isOnboardingComplete(user: Pick<User, 'fullName'> | null | undefined): boolean {
  return typeof user?.fullName === 'string' && user.fullName.trim().length > 0;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly db: DatabaseService,
    private readonly redis: RedisService,
    private readonly queues: QueueService,
    private readonly push: PushNotificationService,
    private readonly twilio: TwilioClientService,
  ) {}

  // ------------------------------------------------------------------ OTP

  /** Redis key holding the current OTP for a phone. */
  private otpKey(phone: string): string {
    return `auth:otp:${normalizePhone(phone)}`;
  }

  /** Redis key holding the failed-attempt counter for the current OTP. */
  private otpAttemptsKey(phone: string): string {
    return `auth:otp_attempts:${normalizePhone(phone)}`;
  }

  async sendOtp(phone: string): Promise<void> {
    const normalized = normalizePhone(phone);
    const ttl = Number(this.config.get('OTP_TTL_SECONDS', '300'));
    const code = String(randomInt(100000, 1000000));

    // 1) Persist the OTP first; fail fast if Redis itself is unreachable.
    await this.redis.setEx(this.otpKey(normalized), code, ttl);
    // Reset any stale attempt counter when a fresh code is issued.
    await this.redis.del(this.otpAttemptsKey(normalized));

    const expiresInMin = Math.max(1, Math.floor(ttl / 60));
    const message = `Your verification code is ${code}. It expires in ${expiresInMin} minutes.`;

    // 2) Dispatch SMS without letting a stalled BullMQ/TCP-Redis connection hang
    //    the HTTP request. Guard enqueue with a short timeout + try/catch; on
    //    timeout/failure fall back to direct Twilio (or dev logging when
    //    Twilio is unconfigured) with a non-blocking catch/log.
    const smsEnqueueTimeoutMs = Math.max(1, Number(this.config.get('SMS_ENQUEUE_TIMEOUT_MS', '2000')) || 2000);
    try {
      await withTimeout(this.queues.enqueueSms(normalized, message), smsEnqueueTimeoutMs);
    } catch (err) {
      this.logger.warn(
        `SMS queue unavailable for ${normalized} (${(err as Error)?.message || err}); ` +
          `falling back to direct SMS send.`,
      );
      void this.twilio
        .sendMessage(normalized, message)
        .catch((e) => this.logger.error(`Direct SMS fallback failed for ${normalized}: ${(e as Error)?.message || e}`));
    }

    // 3) Push is fire-and-forget; external Expo Push latency/errors never block OTP.
    void this.push
      .sendOtpByPhone(normalized, code)
      .catch((err) => this.logger.error(`OTP push failed for ${normalized}: ${(err as Error)?.message || err}`));
  }

  async verifyOtp(phone: string, code: string, role?: string): Promise<TokenPair> {
    const normalizedPhone = normalizePhone(phone);
    const otpKey = this.otpKey(normalizedPhone);
    const attemptsKey = this.otpAttemptsKey(normalizedPhone);
    const ttl = Number(this.config.get('OTP_TTL_SECONDS', '300'));
    const maxAttempts = Math.max(1, Number(this.config.get('OTP_MAX_ATTEMPTS', '5')));

    const stored = await this.redis.get(otpKey);
    // No active code: expired, already consumed, or never issued.
    if (!stored) throw new BadRequestException('Invalid or expired code');

    // Count each verification attempt against the live code. Preserve attempt
    // limits, but only *consume* the code on success or expiry/exhaustion.
    const attempts = await this.redis.incr(attemptsKey);
    if (attempts === 1) await this.redis.expire(attemptsKey, ttl);
    if (attempts > maxAttempts) {
      await this.redis.del(otpKey);
      await this.redis.del(attemptsKey);
      throw new BadRequestException('Too many attempts. Request a new verification code.');
    }

    const storedBuf = Buffer.from(stored);
    const codeBuf = Buffer.from(String(code ?? ''));
    const sameLen = storedBuf.length === codeBuf.length;
    const equal = sameLen && timingSafeEqual(storedBuf, codeBuf);
    if (!equal) {
      // A mistyped code does NOT consume the stored code; it can be retried
      // while it is still valid. The attempt counter above still bounds tries.
      throw new BadRequestException('Invalid code');
    }

    // Successful verification consumes the code.
    await this.redis.del(otpKey);
    await this.redis.del(attemptsKey);

    const existing = await this.findUserByPhone(normalizedPhone);
    const isNewUser = !existing;
    const user = existing ?? (await this.findOrCreateUser(normalizedPhone, this.validateRole(role ?? 'CUSTOMER')));
    await this.db.db
      .update(usersTable)
      .set({ isVerified: true, phone: normalizedPhone, updatedAt: new Date() })
      .where(eq(usersTable.id, user.id));
    const fresh = await this.findUserById(user.id);
    return this.issueTokens(fresh ?? user, isNewUser);
  }

  // ------------------------------------------------------------------ login

  async login(phone: string, password?: string): Promise<TokenPair> {
    const user = await this.findUserByPhone(phone);
    if (!user || !user.passwordHash || !password) {
      throw new BadRequestException('Invalid credentials');
    }
    const ok = bcrypt.compareSync(password, user.passwordHash);
    if (!ok) throw new BadRequestException('Invalid credentials');
    return this.issueTokens(user);
  }

  async setPassword(userId: string, password: string): Promise<void> {
    const hash = bcrypt.hashSync(password, 10);
    await this.db.db.update(usersTable).set({ passwordHash: hash, updatedAt: new Date() }).where(eq(usersTable.id, userId));
  }

  // ------------------------------------------------------------------ tokens

  private validateRole(role: string): (typeof ROLES)[number] {
    if (!ROLES.includes(role as (typeof ROLES)[number])) {
      throw new BadRequestException('Unknown role');
    }
    return role as (typeof ROLES)[number];
  }

  private async findUserByPhone(phone: string): Promise<User | undefined> {
    const normalized = normalizePhone(phone);
    const [row] = await this.db.db.select().from(usersTable).where(eq(usersTable.phone, normalized)).limit(1);
    if (row) return row;
    // Backward compatibility: match a pre-normalization stored phone as-is.
    const raw = phone.trim();
    if (raw && raw !== normalized) {
      const [legacy] = await this.db.db.select().from(usersTable).where(eq(usersTable.phone, raw)).limit(1);
      return legacy;
    }
    return undefined;
  }

  async findUserById(userId: string): Promise<User | undefined> {
    const [row] = await this.db.db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
    return row;
  }

  async findOrCreateUser(phone: string, role: (typeof ROLES)[number]): Promise<User> {
    const normalized = normalizePhone(phone);
    const existing = await this.findUserByPhone(normalized);
    if (existing) return existing;
    const [created] = await this.db.db
      .insert(usersTable)
      .values({ phone: normalized, fullName: '', role, isVerified: false })
      .returning();
    return created as User;
  }

  async issueTokens(user: User, isNewUser = false): Promise<TokenPair> {
    const accessSecret = this.config.get('JWT_ACCESS_SECRET', 'car-care-access-secret');
    const refreshSecret = this.config.get('JWT_REFRESH_SECRET', 'car-care-refresh-secret');
    const accessTtl = Number(this.config.get('ACCESS_TOKEN_TTL_MINUTES', 15));
    const refreshTtl = Number(this.config.get('REFRESH_TOKEN_TTL_SECONDS', 604800)); // 7 days

    const accessToken = sign({ sub: user.id, role: user.role }, accessSecret, {
      expiresIn: `${Math.max(1, accessTtl)}m`,
    });
    const jti = randomUUID();
    const refreshToken = sign({ sub: user.id, role: user.role, jti }, refreshSecret, {
      expiresIn: `${Math.max(1, refreshTtl)}s`,
    });

    const key = `auth:refresh:${user.id}`;
    await this.redis.sadd(key, jti);
    await this.redis.expire(key, refreshTtl + 60);

    this.logger.log(`Issued tokens for user ${user.id} role ${user.role}`);
    return {
      accessToken,
      refreshToken,
      userId: user.id,
      role: user.role,
      accessTokenExpiresAt: new Date(Date.now() + accessTtl * 60000).toISOString(),
      refreshTokenExpiresAt: new Date(Date.now() + refreshTtl * 1000).toISOString(),
      isNewUser,
      onboardingComplete: isOnboardingComplete(user),
      fullName: user.fullName ?? '',
      phone: user.phone ?? '',
    };
  }

  verifyAccessToken(token: string): JwtPayload {
    const secret = this.config.get('JWT_ACCESS_SECRET', 'car-care-access-secret');
    try {
      return verifyToken(token, secret) as JwtPayload;
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }
  }

  async refreshTokens(refreshToken: string): Promise<TokenPair> {
    const secret = this.config.get('JWT_REFRESH_SECRET', 'car-care-refresh-secret');
    const refreshTtl = Number(this.config.get('REFRESH_TOKEN_TTL_SECONDS', 604800));
    let payload: JwtPayload;
    try {
      payload = verifyToken(refreshToken, secret) as JwtPayload;
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }
    const { sub: userId, role, jti } = payload;
    if (!userId || !jti) throw new UnauthorizedException('Invalid refresh token');

    const members = await this.redis.smembers(`auth:refresh:${userId}`);
    if (!members.includes(jti)) throw new UnauthorizedException('Refresh token revoked or expired');

    // Rotate: drop old jti and issue fresh pair.
    await this.redis.srem(`auth:refresh:${userId}`, jti);
    const user = await this.findUserById(userId);
    if (!user) throw new UnauthorizedException('User not found');
    return this.issueTokens(user);
  }

  async revokeUserTokens(userId: string): Promise<void> {
    const user = await this.findUserById(userId);
    await this.redis.delAll([
      `auth:refresh:${userId}`,
      `auth:pushtokens:${userId}`,
      ...(user ? [`auth:otp:${user.phone}`] : []),
    ]);
  }

  // ------------------------------------------------------------------ profiles

  async updateProfile(userId: string, updates: { fullName?: string; email?: string; avatarUrl?: string }): Promise<User> {
    const data: Record<string, unknown> = { updatedAt: new Date() };
    if (updates.fullName !== undefined) data.fullName = updates.fullName;
    if (updates.email !== undefined) data.email = updates.email;
    if (updates.avatarUrl !== undefined) data.avatarUrl = updates.avatarUrl;
    const [updated] = await this.db.db
      .update(usersTable)
      .set(data)
      .where(eq(usersTable.id, userId))
      .returning();
    if (!updated) throw new BadRequestException('Profile not found');
    return updated as User;
  }

  async hash(password: string): Promise<string> {
    return bcrypt.hashSync(password, 10);
  }

}
