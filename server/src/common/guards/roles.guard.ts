import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { JwtPayload } from '../../auth/auth.service';

const VALID_ROLES = ['CUSTOMER', 'GARAGE_OWNER', 'ADMIN'];

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [context.getHandler(), context.getClass()]);
    if (!roles || roles.length === 0) return true;

    const user = context.switchToHttp().getRequest<Request & { user?: JwtPayload }>().user;
    if (!user) throw new ForbiddenException('Authentication required');

    if (!VALID_ROLES.includes(user.role ?? '')) {
      throw new ForbiddenException(`Role ${user.role} is not permitted to call this endpoint`);
    }
    if (!roles.includes(user.role)) {
      throw new ForbiddenException(`Insufficient privileges: expected one of ${roles.join(', ')}`);
    }

    return true;
  }
}

