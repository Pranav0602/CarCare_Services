import { Injectable, CanActivate, ExecutionContext, UnauthorizedException, ForbiddenException } from '@nestjs/common';
import { Request } from 'express';
import { AuthService, JwtPayload, isAccountActive } from '../../auth/auth.service';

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
    // Suspended/deactivated accounts are rejected immediately (authoritative DB status).
    const user = await this.authService.findUserById(payload.sub).catch(() => undefined);
    if (user && !isAccountActive(user)) {
      throw new ForbiddenException(`Account is ${user.accountStatus}`);
    }
    request.user = payload;
    return true;
  }
}
