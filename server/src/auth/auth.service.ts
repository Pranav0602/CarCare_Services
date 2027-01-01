import { BadRequestException, ForbiddenException, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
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
import { User, users as usersTable, garages as garagesTable, auditLogs } from '../infra/database/schema';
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
  isNewUser: boolean;
  onboardingComplete: boolean;
  fullName: string;
  phone: string;
  accountStatus: string;
  mustChangePassword: boolean;
  email?: string | null;
}

const ROLES = ['CUSTOMER', 'GARAGE_OWNER', 'ADMIN'] as const;

export function isOnboardingComplete(user: Pick<User, 'fullName'> | null | undefined): boolean {
  return typeof user?.fullName === 'string' && user.fullName.trim().length > 0;
}

/** Treat missing status (pre-migration rows / mocks) as ACTIVE for backward compatibility. */
export function isAccountActive(user: Pick<User, 'accountStatus'> | null | undefined): boolean {
  const s = (user as { accountStatus?: string } | null | undefined)?.accountStatus;
  return !s || s === 'ACTIVE';
}

export function assertAccountActive(user: User): void {
  if (!isAccountActive(user)) {
    throw new ForbiddenException(`Account is ${(user as User).accountStatus}. Contact support.`);
  }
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

  private getSecret(name: string, fallback: string): string {
    const value = this.config.get<string>(name);
    if (!value) {
      if (this.config.get('NODE_ENV') === 'production') {
        throw new Error(`${name} must be set in production`);
      }
      return fallback;
    }
    return value;
  }

  private async writeAudit(actorId: string, actorRole: string, action: string, entityType: string, entityId?: string, metadata?: Record<string, unknown>): Promise<void> {
    try {
      await this.db.db.insert(auditLogs).values({ actorId, actorRole, action, entityType, entityId: entityId ?? null, metadata: metadata ?? null });
    } catch {
      /* audit is best-effort in the auth path; never block login on it */
    }
  }

  // ------------------------------------------------------------------ OTP

  private otpKey(phone: string): string {
    return `auth:otp:${normalizePhone(phone)}`;
  }

  private otpAttemptsKey(phone: string): string {
    return `auth:otp_attempts:${normalizePhone(phone)}`;
  }

  async sendOtp(phone: string): Promise<void> {
    const normalized = normalizePhone(phone);
    const ttl = Number(this.config.get('OTP_TTL_SECONDS', '300'));
    const code = String(randomInt(100000, 1000000));

    await this.redis.setEx(this.otpKey(normalized), code, ttl);
    await this.redis.del(this.otpAttemptsKey(normalized));

    const expiresInMin = Math.max(1, Math.floor(ttl / 60));
    const message = `Your verification code is ${code}. It expires in ${expiresInMin} minutes.`;

    const smsEnqueueTimeoutMs = Math.max(1, Number(this.config.get('SMS_ENQUEUE_TIMEOUT_MS', '2000')) || 2000);
    try {
      await withTimeout(this.queues.enqueueSms(normalized, message), smsEnqueueTimeoutMs);
    } catch (err) {
      this.logger.warn(
        `SMS queue unavailable for ${normalized} (${(err as Error)?.message || err}); falling back to direct SMS send.`,
      );
      void this.twilio
        .sendMessage(normalized, message)
        .catch((e) => this.logger.error(`Direct SMS fallback failed for ${normalized}: ${(e as Error)?.message || e}`));
    }

    void this.push
      .sendOtpByPhone(normalized, code)
      .catch((err) => this.logger.error(`OTP push failed for ${normalized}: ${(err as Error)?.message || err}`));
  }

  /**
   * Public OTP verification. Locked to CUSTOMER creation: `role: 'ADMIN'` is always
   * rejected, `GARAGE_OWNER` must use the dedicated garage flow. An existing account
   * keeps its stored role (no silent escalation).
   */
  async verifyOtp(phone: string, code: string, role?: string): Promise<TokenPair> {
    const requested = role ?? 'CUSTOMER';
    if (requested === 'ADMIN') throw new ForbiddenException('Admin accounts cannot be created via public signup');
    if (requested !== 'CUSTOMER') {
      throw new BadRequestException('Use the garage partner sign-in flow to register as a garage owner');
    }
    return this.verifyOtpInternal(phone, code, 'CUSTOMER');
  }

  /** Dedicated garage-partner OTP verification (creates GARAGE_OWNER, never ADMIN). */
  async verifyGarageOtp(phone: string, code: string): Promise<TokenPair> {
    return this.verifyOtpInternal(phone, code, 'GARAGE_OWNER');
  }

  private async verifyOtpInternal(phone: string, code: string, desiredRole: 'CUSTOMER' | 'GARAGE_OWNER'): Promise<TokenPair> {
    const normalizedPhone = normalizePhone(phone);
    const otpKey = this.otpKey(normalizedPhone);
    const attemptsKey = this.otpAttemptsKey(normalizedPhone);
    const ttl = Number(this.config.get('OTP_TTL_SECONDS', '300'));
    const maxAttempts = Math.max(1, Number(this.config.get('OTP_MAX_ATTEMPTS', '5')));

    const stored = await this.redis.get(otpKey);
    if (!stored) throw new BadRequestException('Invalid or expired code');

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
    if (!equal) throw new BadRequestException('Invalid code');

    await this.redis.del(otpKey);
    await this.redis.del(attemptsKey);

    const existing = await this.findUserByPhone(normalizedPhone);
    if (existing) {
      // No silent escalation: a CUSTOMER phone cannot become GARAGE_OWNER/ADMIN here, and vice versa for garage flow.
      if (desiredRole === 'GARAGE_OWNER' && existing.role === 'CUSTOMER') {
        throw new ForbiddenException('This phone is already registered as a customer account. Sign in as a customer.');
      }
      if (desiredRole === 'CUSTOMER' && existing.role === 'GARAGE_OWNER') {
        throw new ForbiddenException('This phone is registered as a garage partner account. Use partner sign-in.');
      }
      if (existing.role === 'ADMIN') {
        throw new ForbiddenException('Admin accounts must sign in with password');
      }
      assertAccountActive(existing);
    }
    const isNewUser = !existing;
    const user = existing ?? (await this.findOrCreateUser(normalizedPhone, desiredRole));
    assertAccountActive(user);
    await this.db.db
      .update(usersTable)
      .set({ isVerified: true, phone: normalizedPhone, updatedAt: new Date() })
      .where(eq(usersTable.id, user.id));
    const fresh = await this.findUserById(user.id);
    return this.issueTokens(fresh ?? user, isNewUser);
  }

  // ------------------------------------------------------------------ login

  async login(identifier: string, password?: string): Promise<TokenPair> {
    const user = await this.findUserByIdentifier(identifier);
    if (!user || !user.passwordHash || !password) {
      throw new UnauthorizedException('Invalid credentials');
    }
    assertAccountActive(user);
    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) throw new UnauthorizedException('Invalid credentials');
    // Admins must use the dedicated admin login (audit-logged, stricter rate limit).
    if (user.role === 'ADMIN') throw new ForbiddenException('Use the admin sign-in');
    return this.issueTokens(user);
  }

  /** Admin-only password login (rate-limited at controller, audit-logged, strict role check). */
  async adminLogin(identifier: string, password: string): Promise<TokenPair> {
    const user = await this.findUserByIdentifier(identifier);
    if (!user || !user.passwordHash) throw new UnauthorizedException('Invalid credentials');
    assertAccountActive(user);
    const ok = await bcrypt.compare(password ?? '', user.passwordHash);
    if (!ok) throw new UnauthorizedException('Invalid credentials');
    if (user.role !== 'ADMIN') throw new ForbiddenException('Admin access required');
    await this.writeAudit(user.id, user.role, 'admin.login', 'user', user.id);
    return this.issueTokens(user);
  }

  async setPassword(userId: string, password: string): Promise<void> {
    // Only the forced-change flow (provisioned/seeded accounts) may set a
    // password without proving the current one. Everyone else must use
    // changePassword, which verifies the current password.
    const user = await this.findUserById(userId);
    if (!user) throw new UnauthorizedException('Account not found');
    if (!user.mustChangePassword) {
      throw new BadRequestException('Use change password with your current password');
    }
    const hash = await bcrypt.hash(password, 10);
    await this.db.db.update(usersTable).set({ passwordHash: hash, mustChangePassword: false, updatedAt: new Date() }).where(eq(usersTable.id, userId));
  }

  /** Authenticated password change: verifies current password, revokes all refresh tokens, issues a fresh pair. */
  async changePassword(userId: string, currentPassword: string, newPassword: string): Promise<TokenPair> {
    const user = await this.findUserById(userId);
    if (!user || !user.passwordHash) throw new UnauthorizedException('Current password is not set');
    assertAccountActive(user);
    const ok = await bcrypt.compare(currentPassword ?? '', user.passwordHash);
    if (!ok) throw new UnauthorizedException('Current password is incorrect');
    const hash = await bcrypt.hash(newPassword, 10);
    await this.db.db.update(usersTable).set({ passwordHash: hash, mustChangePassword: false, updatedAt: new Date() }).where(eq(usersTable.id, userId));
    await this.redis.del(`auth:refresh:${userId}`);
    const fresh = await this.findUserById(userId);
    return this.issueTokens(fresh ?? { ...user, passwordHash: hash });
  }

  // ------------------------------------------------------------------ tokens

  private validateRole(role: string): (typeof ROLES)[number] {
    if (!ROLES.includes(role as (typeof ROLES)[number])) throw new BadRequestException('Unknown role');
    return role as (typeof ROLES)[number];
  }

  async findUserByPhone(phone: string): Promise<User | undefined> {
    const normalized = normalizePhone(phone);
    const [row] = await this.db.db.select().from(usersTable).where(eq(usersTable.phone, normalized)).limit(1);
    if (row) return row;
    const raw = phone.trim();
    if (raw && raw !== normalized) {
      const [legacy] = await this.db.db.select().from(usersTable).where(eq(usersTable.phone, raw)).limit(1);
      return legacy;
    }
    return undefined;
  }

  async findUserByEmail(email: string): Promise<User | undefined> {
    const [row] = await this.db.db.select().from(usersTable).where(eq(usersTable.email, email.trim().toLowerCase())).limit(1);
    return row;
  }

  async findUserByIdentifier(identifier: string): Promise<User | undefined> {
    const value = (identifier ?? '').trim();
    if (!value) return undefined;
    if (value.includes('@')) return this.findUserByEmail(value);
    return this.findUserByPhone(value);
  }

  async findUserById(userId: string): Promise<User | undefined> {
    const [row] = await this.db.db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
    return row;
  }

  async findOrCreateUser(phone: string, role: (typeof ROLES)[number]): Promise<User> {
    if (role === 'ADMIN') throw new ForbiddenException('Admin accounts cannot be self-created');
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
    assertAccountActive(user);
    const accessSecret = this.getSecret('JWT_ACCESS_SECRET', 'car-care-access-secret');
    const refreshSecret = this.getSecret('JWT_REFRESH_SECRET', 'car-care-refresh-secret');
    const accessTtl = Number(this.config.get('ACCESS_TOKEN_TTL_MINUTES', 15));
    const refreshTtl = Number(this.config.get('REFRESH_TOKEN_TTL_SECONDS', 604800));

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

    try {
      await this.db.db.update(usersTable).set({ lastLoginAt: new Date() }).where(eq(usersTable.id, user.id));
    } catch {
      /* last_login_at column arrives with migration 003; never block issuance */
    }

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
      accountStatus: (user as User).accountStatus ?? 'ACTIVE',
      mustChangePassword: Boolean((user as User).mustChangePassword),
      email: user.email ?? null,
    };
  }

  verifyAccessToken(token: string): JwtPayload {
    const secret = this.getSecret('JWT_ACCESS_SECRET', 'car-care-access-secret');
    try {
      return verifyToken(token, secret) as JwtPayload;
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }
  }

  async refreshTokens(refreshToken: string): Promise<TokenPair> {
    const secret = this.getSecret('JWT_REFRESH_SECRET', 'car-care-refresh-secret');
    let payload: JwtPayload;
    try {
      payload = verifyToken(refreshToken, secret) as JwtPayload;
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }
    const { sub: userId, jti } = payload;
    if (!userId || !jti) throw new UnauthorizedException('Invalid refresh token');

    const members = await this.redis.smembers(`auth:refresh:${userId}`);
    if (!members.includes(jti)) throw new UnauthorizedException('Refresh token revoked or expired');

    await this.redis.srem(`auth:refresh:${userId}`, jti);
    const user = await this.findUserById(userId);
    if (!user) throw new UnauthorizedException('User not found');
    if (!isAccountActive(user)) {
      await this.redis.del(`auth:refresh:${userId}`);
      throw new ForbiddenException(`Account is ${user.accountStatus}`);
    }
    return this.issueTokens(user);
  }

  async revokeUserTokens(userId: string): Promise<void> {
    const user = await this.findUserById(userId).catch(() => undefined);
    await this.redis.delAll([
      `auth:refresh:${userId}`,
      `auth:pushtokens:${userId}`,
      ...(user?.phone ? [`auth:otp:${user.phone}`] : []),
    ]);
  }

  /** Enriched `/auth/me` payload shared by all three roles. */
  async getMe(userId: string) {
    const user = await this.findUserById(userId);
    if (!user) throw new UnauthorizedException('User not found');
    assertAccountActive(user);
    const { passwordHash: _passwordHash, ...safe } = user as User & { passwordHash?: string };
    let garages: Array<Pick<typeof garagesTable.$inferSelect, 'id' | 'name' | 'isVerified' | 'verificationStatus' | 'isAcceptingOrders'>> = [];
    if (user.role === 'GARAGE_OWNER') {
      try {
        garages = await this.db.db.select().from(garagesTable).where(eq(garagesTable.ownerId, userId));
      } catch {
        garages = [];
      }
    }
    return {
      user: { ...safe, onboardingComplete: isOnboardingComplete(user) },
      role: user.role,
      accountStatus: (user as User).accountStatus ?? 'ACTIVE',
      mustChangePassword: Boolean((user as User).mustChangePassword),
      onboardingComplete: isOnboardingComplete(user),
      garages,
    };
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
    return bcrypt.hash(password, 10);
  }

  validateRolePublic(role: string) {
    return this.validateRole(role);
  }
}
