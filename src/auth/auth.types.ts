import type { Request } from 'express';
import type {
  MembershipRole,
  PlatformRole,
  UserTier,
} from '../generated/prisma/enums.js';

export interface AuthenticatedUser {
  id: string;
  email: string;
  displayName: string;
  tier: UserTier;
  platformRoles: PlatformRole[];
  memberships: Array<{
    gymId: string;
    roles: MembershipRole[];
  }>;
}

export interface AuthenticatedRequest extends Request {
  authUser: AuthenticatedUser;
  authSessionId: string;
}
