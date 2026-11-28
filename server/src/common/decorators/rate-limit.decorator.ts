import { SetMetadata } from '@nestjs/common';

export const RATE_LIMIT_KEY = 'rateLimit';

export interface RateLimitConfig {
  /** Unique bucket key, e.g. 'auth.request-otp' */
  key: string;
  limit: number;
  ttlSeconds: number;
  /** When true, bucket per authenticated user instead of per IP */
  scopeByUser?: boolean;
}

/**
 * Declare a rate limit bucket on a controller method. Applied globally via RateLimitGuard.
 * Usage:
 *   @UseGuards(RateLimitGuard)
 *   @RateLimit({ key: 'auth.request-otp', limit: 5, ttlSeconds: 300 })
 */
export const RateLimit = (config: RateLimitConfig) => SetMetadata(RATE_LIMIT_KEY, config);
