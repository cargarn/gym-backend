import {
  ConflictException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OAuth2Client } from 'google-auth-library';
import { createHash, randomBytes } from 'node:crypto';
import { Prisma } from '../generated/prisma/client.js';
import { AuthProvider } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AuthenticatedUser } from './auth.types.js';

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

    const userId = await this.findOrCreateGoogleUser(profile);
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

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
