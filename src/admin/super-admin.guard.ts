import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/auth.types.js';
import { PlatformRole } from '../generated/prisma/enums.js';

@Injectable()
export class SuperAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();

    if (!request.authUser.platformRoles.includes(PlatformRole.SUPER_ADMIN)) {
      throw new ForbiddenException('SuperAdmin access is required.');
    }

    return true;
  }
}
