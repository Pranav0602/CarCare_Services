import { BadRequestException, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { sign, verify as verifyToken } from 'jsonwebtoken';
import { randomInt, randomUUID, timingSafeEqual } from 'crypto';
import bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { DatabaseService } from '../infra/database/database.service';
import { RedisService } from '../infra/redis/redis.service';
import { QueueService } from '../infra/queues/queue.service';
import { PushNotificationService } from '../infra/queues/push-notification.service';
import { User, users as usersTable } from '../infra/database/schema';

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
}

const ROLES = ['CUSTOMER', 'GARAGE_OWNER', 'ADMIN'] as const;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly db: DatabaseService,
    private readonly redis: RedisService,
    private readonly queues: QueueService,
    private readonly push: PushNotificationService,
  ) {}

  // ------------------------------------------------------------------ OTP

  async sendOtp(phone: string): Promise<void> {
    const ttl = Number(this.config.get('OTP_TTL_SECONDS', '300'));
    const code = String(randomInt(100000, 1000000));
    await this.redis.setEx(`auth:otp:${phone}`, code, ttl);
    const expiresInMin = Math.floor(ttl / 60);
    await this.queues.enqueueSms(
      phone,
      `Your verification code is ${code}. It expires in ${expiresInMin} minutes.`,
    );
    await this.push.sendOtpByPhone(phone, code);
  }

  async verifyOtp(phone: string, code: string, role?: string): Promise<TokenPair> {
    const stored = await this.redis.get(`auth:otp:${phone}`);
    if (!stored) throw new BadRequestException('Invalid or expired code');
    const storedBuf = Buffer.from(stored);
    const codeBuf = Buffer.from(code);
    const sameLen = storedBuf.length === codeBuf.length;
    const equal = sameLen && timingSafeEqual(storedBuf, codeBuf);
    await this.redis.del(`auth:otp:${phone}`);
    if (!equal) throw new BadRequestException('Invalid code');

    const user = await this.findOrCreateUser(phone, this.validateRole(role ?? 'CUSTOMER'));
    await this.db.db
      .update(usersTable)
      .set({ isVerified: true, updatedAt: new Date() })
      .where(eq(usersTable.id, user.id));
    return this.issueTokens(user);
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
    const [row] = await this.db.db.select().from(usersTable).where(eq(usersTable.phone, phone)).limit(1);
    return row;
  }

  async findUserById(userId: string): Promise<User | undefined> {
    const [row] = await this.db.db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
    return row;
  }

  async findOrCreateUser(phone: string, role: (typeof ROLES)[number]): Promise<User> {
    const existing = await this.findUserByPhone(phone);
    if (existing) return existing;
    const [created] = await this.db.db
      .insert(usersTable)
      .values({ phone, fullName: '', role, isVerified: false })
      .returning();
    return created as User;
  }

  async issueTokens(user: User): Promise<TokenPair> {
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
