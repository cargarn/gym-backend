import {
  BadRequestException,
  ConflictException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OAuth2Client } from 'google-auth-library';
import { createHash, randomBytes } from 'node:crypto';
import { Prisma } from '../generated/prisma/client.js';
import { AuthProvider, PlatformRole } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AuthenticatedUser } from './auth.types.js';
import { AcceptInvitationDto } from './dto/accept-invitation.dto.js';
import { PasswordSignInDto } from './dto/password-sign-in.dto.js';
import { hashPassword, verifyPassword } from './password-hasher.js';

const SESSION_LIFETIME_MS = 14 * 24 * 60 * 60 * 1000;

interface GoogleProfile {
  subject: string;
  email: string;
  displayName: string;
}

@Injectable()
export class AuthService {
  private readonly googleClient = new OAuth2Client();
  private readonly isProduction: boolean;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {
    this.isProduction = config.get<string>('NODE_ENV') === 'production';
  }

  get sessionCookieName(): string {
    return this.isProduction ? '__Host-gym_session' : 'gym_session';
  }

  get sessionCookieOptions() {
    return {
      httpOnly: true,
      secure: this.isProduction,
      sameSite: 'lax' as const,
      path: '/',
      maxAge: SESSION_LIFETIME_MS,
    };
  }

  async signInWithGoogle(idToken: string): Promise<{
    token: string;
    user: AuthenticatedUser;
  }> {
    const clientId = this.config.get<string>('GOOGLE_CLIENT_ID');

    if (!clientId) {
      throw new ServiceUnavailableException(
        'Google sign-in is not configured.',
      );
    }

    let profile: GoogleProfile;

    try {
      const ticket = await this.googleClient.verifyIdToken({
        idToken,
        audience: clientId,
      });
      const payload = ticket.getPayload();

      if (!payload?.sub || !payload.email || payload.email_verified !== true) {
        throw new UnauthorizedException(
          'Google account must provide a verified email.',
        );
      }

      profile = {
        subject: payload.sub,
        email: payload.email.trim().toLowerCase(),
        displayName: payload.name?.trim() || payload.email,
      };
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }

      throw new UnauthorizedException('Google ID token is invalid.', {
        cause: error,
      });
    }

    const identityWhere = {
      provider_providerSubject: {
        provider: AuthProvider.GOOGLE,
        providerSubject: profile.subject,
      },
    };
    const [existingIdentity, existingUser] = await Promise.all([
      this.prisma.authIdentity.findUnique({
        where: identityWhere,
        select: { userId: true },
      }),
      this.prisma.user.findUnique({
        where: { email: profile.email },
        select: { id: true },
      }),
    ]);
    const accountUserId = existingIdentity?.userId ?? existingUser?.id;

    if (accountUserId) {
      const superAdminGrant = await this.prisma.platformRoleGrant.findUnique({
        where: { role: PlatformRole.SUPER_ADMIN },
        select: { userId: true },
      });
      if (superAdminGrant?.userId === accountUserId) {
        throw new UnauthorizedException(
          'The platform administrator must use password sign-in.',
        );
      }
    }

    const userId = await this.findOrCreateGoogleUser(profile);
    return this.issueSession(userId);
  }

  async signInWithPassword(
    credentials: PasswordSignInDto,
  ): Promise<{ token: string; user: AuthenticatedUser }> {
    const user = await this.prisma.user.findUnique({
      where: { email: credentials.email.trim().toLowerCase() },
      select: { id: true, passwordHash: true },
    });

    if (
      !user?.passwordHash ||
      !(await verifyPassword(credentials.password, user.passwordHash))
    ) {
      throw new UnauthorizedException('Email or password is incorrect.');
    }

    return this.issueSession(user.id);
  }

  async acceptInvitation(invitation: AcceptInvitationDto): Promise<void> {
    const tokenHash = this.hashToken(invitation.token);
    const acceptedAt = new Date();

    await this.prisma.$transaction(async (transaction) => {
      const pendingInvitation = await transaction.accountInvitation.findUnique({
        where: { tokenHash },
      });

      if (
        !pendingInvitation ||
        pendingInvitation.acceptedAt ||
        pendingInvitation.expiresAt <= acceptedAt
      ) {
        throw new BadRequestException(
          'This invitation is invalid, expired, or already accepted.',
        );
      }

      const existingUser = await transaction.user.findUnique({
        where: { email: pendingInvitation.email },
        select: { id: true },
      });
      if (existingUser) {
        throw new ConflictException(
          'An account already exists for this invitation email.',
        );
      }

      const claimedInvitation = await transaction.accountInvitation.updateMany({
        where: {
          id: pendingInvitation.id,
          acceptedAt: null,
          expiresAt: { gt: acceptedAt },
        },
        data: { acceptedAt },
      });
      if (claimedInvitation.count !== 1) {
        throw new BadRequestException(
          'This invitation is invalid, expired, or already accepted.',
        );
      }

      await transaction.user.create({
        data: {
          email: pendingInvitation.email,
          displayName: pendingInvitation.displayName,
          passwordHash: await hashPassword(invitation.password),
          memberships: {
            create: {
              gymId: pendingInvitation.gymId,
              roles: { create: { role: pendingInvitation.role } },
            },
          },
        },
      });
    });
  }

  async authenticateSession(token: string): Promise<{
    id: string;
    user: AuthenticatedUser;
  }> {
    const session = await this.prisma.authSession.findFirst({
      where: {
        tokenHash: this.hashToken(token),
        expiresAt: { gt: new Date() },
      },
      select: { id: true, userId: true },
    });

    if (!session) {
      throw new UnauthorizedException('Session is invalid or expired.');
    }

    return {
      id: session.id,
      user: await this.loadAuthenticatedUser(session.userId),
    };
  }

  async revokeSession(sessionId: string, userId: string): Promise<void> {
    await this.prisma.authSession.deleteMany({
      where: { id: sessionId, userId },
    });
  }

  async loadAuthenticatedUser(userId: string): Promise<AuthenticatedUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        displayName: true,
        tier: true,
        platformRoleGrants: { select: { role: true } },
        memberships: {
          select: {
            gymId: true,
            roles: { select: { role: true } },
          },
        },
      },
    });

    if (!user) {
      throw new UnauthorizedException('Session user no longer exists.');
    }

    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      tier: user.tier,
      platformRoles: user.platformRoleGrants.map(({ role }) => role),
      memberships: user.memberships.map(({ gymId, roles }) => ({
        gymId,
        roles: roles.map(({ role }) => role),
      })),
    };
  }

  private async findOrCreateGoogleUser(
    profile: GoogleProfile,
  ): Promise<string> {
    const identityWhere = {
      provider_providerSubject: {
        provider: AuthProvider.GOOGLE,
        providerSubject: profile.subject,
      },
    };

    const existingIdentity = await this.prisma.authIdentity.findUnique({
      where: identityWhere,
      select: { userId: true },
    });

    if (existingIdentity) {
      await this.prisma.authIdentity.update({
        where: identityWhere,
        data: { lastUsedAt: new Date() },
      });
      return existingIdentity.userId;
    }

    try {
      return await this.prisma.$transaction(async (transaction) => {
        const existingUser = await transaction.user.findUnique({
          where: { email: profile.email },
          select: { id: true },
        });
        const user =
          existingUser ??
          (await transaction.user.create({
            data: {
              email: profile.email,
              displayName: profile.displayName,
            },
            select: { id: true },
          }));

        await transaction.authIdentity.create({
          data: {
            provider: AuthProvider.GOOGLE,
            providerSubject: profile.subject,
            userId: user.id,
          },
        });

        return user.id;
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const linkedIdentity = await this.prisma.authIdentity.findUnique({
          where: identityWhere,
          select: { userId: true },
        });

        if (linkedIdentity) {
          return linkedIdentity.userId;
        }

        throw new ConflictException(
          'This Google account could not be linked to the existing user.',
          { cause: error },
        );
      }

      throw error;
    }
  }

  private async issueSession(
    userId: string,
  ): Promise<{ token: string; user: AuthenticatedUser }> {
    const token = randomBytes(32).toString('base64url');
    await this.prisma.authSession.create({
      data: {
        tokenHash: this.hashToken(token),
        userId,
        expiresAt: new Date(Date.now() + SESSION_LIFETIME_MS),
      },
    });
    return { token, user: await this.loadAuthenticatedUser(userId) };
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
