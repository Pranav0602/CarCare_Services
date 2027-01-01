import { Injectable, CanActivate, ExecutionContext, UnauthorizedException, ForbiddenException } from '@nestjs/common';
import { Request } from 'express';
import { AuthService, JwtPayload, isAccountActive } from '../../auth/auth.service';

/**
 * Paths a must-change-password account may still call (to actually change the
 * password, inspect its own session, or sign out). Everything else is blocked
 * until the temporary password is replaced.
 */
const MUST_CHANGE_ALLOWLIST = ['/auth/me', '/auth/set-password', '/auth/change-password', '/auth/refresh', '/auth/revoke'];

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request & { user?: JwtPayload }>();
    const header = request.headers?.authorization;
    const raw = Array.isArray(header) ? header[0] : header;
    if (!raw || !raw.toLowerCase().startsWith('bearer ')) {
      throw new UnauthorizedException('Authentication token is missing or malformed');
    }
    const token = raw.slice(7).trim();
    const payload = this.authService.verifyAccessToken(token);
    // Authoritative DB re-check (fail-closed): suspended/deactivated accounts
    // are rejected immediately, and a token for a deleted account no longer
    // passes just because the lookup missed.
    const user = await this.authService.findUserById(payload.sub).catch(() => undefined);
    if (!user) {
      throw new UnauthorizedException('Account not found');
    }
    if (!isAccountActive(user)) {
      throw new ForbiddenException(`Account is ${user.accountStatus}`);
    }
    if (user.mustChangePassword) {
      const path = (request.path ?? request.url ?? '').split('?')[0];
      if (!MUST_CHANGE_ALLOWLIST.some((allowed) => path === allowed || path.endsWith(allowed))) {
        throw new ForbiddenException('Password change required');
      }
    }
    request.user = payload;
    return true;
  }
}
