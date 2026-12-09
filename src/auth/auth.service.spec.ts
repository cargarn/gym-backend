import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OAuth2Client, type LoginTicket } from 'google-auth-library';
import { UserTier } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthService } from './auth.service.js';

describe('AuthService', () => {
  const user = {
    id: 'user-id',
    email: 'person@example.com',
    displayName: 'Person',
    tier: UserTier.NORMAL,
    platformRoleGrants: [],
    memberships: [],
  };
  const transaction = {
    user: {
      findUnique: vi.fn(),
      create: vi.fn(),
    },
    accountInvitation: {
      findUnique: vi.fn(),
      updateMany: vi.fn(),
    },
    authIdentity: {
      create: vi.fn(),
    },
  };
  const prisma = {
    $transaction: vi.fn(),
    authIdentity: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    authSession: {
      create: vi.fn(),
      findFirst: vi.fn(),
    },
    platformRoleGrant: {
      findUnique: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
    },
  };
  const config = {
    get: vi.fn((key: string) =>
      key === 'NODE_ENV' ? 'test' : 'google-client-id',
    ),
  };
  let service: AuthService;
  let verifyIdToken: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    transaction.user.findUnique.mockResolvedValue(null);
    transaction.user.create.mockResolvedValue({ id: user.id });
    transaction.authIdentity.create.mockResolvedValue({});
    transaction.accountInvitation.findUnique.mockResolvedValue(null);
    transaction.accountInvitation.updateMany.mockResolvedValue({ count: 1 });
    prisma.$transaction.mockImplementation(
      async (callback: (tx: typeof transaction) => Promise<unknown>) =>
        callback(transaction),
    );
    prisma.authIdentity.findUnique.mockResolvedValue(null);
    prisma.authSession.create.mockResolvedValue({});
    prisma.platformRoleGrant.findUnique.mockResolvedValue(null);
    prisma.user.findUnique.mockResolvedValue(user);
    verifyIdToken = vi.spyOn(OAuth2Client.prototype, 'verifyIdToken');
    service = new AuthService(
      prisma as unknown as PrismaService,
      config as unknown as ConfigService,
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('creates a local user and session from a verified Google identity', async () => {
    verifyIdToken.mockResolvedValue({
      getPayload: () => ({
        sub: 'google-subject',
        email: 'Person@Example.com',
        email_verified: true,
        name: 'Person',
      }),
    } as LoginTicket);

    const result = await service.signInWithGoogle('test-id-token');

    expect(result.user).toEqual({
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      tier: UserTier.NORMAL,
      platformRoles: [],
      memberships: [],
    });
    expect(transaction.authIdentity.create).toHaveBeenCalledWith({
      data: {
        provider: 'GOOGLE',
        providerSubject: 'google-subject',
        userId: user.id,
      },
    });
    expect(prisma.authSession.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        tokenHash: expect.stringMatching(/^[a-f0-9]{64}$/),
        userId: user.id,
        expiresAt: expect.any(Date),
      }),
    });
    expect(result.token).not.toBe(
      prisma.authSession.create.mock.calls[0][0].data.tokenHash,
    );
  });

  it('rejects a Google identity without a verified email', async () => {
    verifyIdToken.mockResolvedValue({
      getPayload: () => ({
        sub: 'google-subject',
        email: 'person@example.com',
        email_verified: false,
      }),
    } as LoginTicket);

    await expect(
      service.signInWithGoogle('test-id-token'),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('does not link a Google identity to the SuperAdmin account', async () => {
    verifyIdToken.mockResolvedValue({
      getPayload: () => ({
        sub: 'google-subject',
        email: 'admin@example.com',
        email_verified: true,
        name: 'Platform administrator',
      }),
    } as LoginTicket);
    prisma.user.findUnique.mockResolvedValue({ id: 'admin-id' });
    prisma.platformRoleGrant.findUnique.mockResolvedValue({
      userId: 'admin-id',
    });

    await expect(
      service.signInWithGoogle('test-id-token'),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(transaction.authIdentity.create).not.toHaveBeenCalled();
  });

  it('rejects expired or unknown session tokens', async () => {
    prisma.authSession.findFirst.mockResolvedValue(null);

    await expect(
      service.authenticateSession('unknown-session'),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('authenticates a password account and issues a hashed session', async () => {
    const { hashPassword } = await import('./password-hasher.js');
    const passwordHash = await hashPassword('correct horse battery staple');
    prisma.user.findUnique
      .mockResolvedValueOnce({ id: user.id, passwordHash })
      .mockResolvedValueOnce(user);

    const result = await service.signInWithPassword({
      email: ' Person@Example.com ',
      password: 'correct horse battery staple',
    });

    expect(result.user.id).toBe(user.id);
    expect(prisma.user.findUnique).toHaveBeenNthCalledWith(1, {
      where: { email: 'person@example.com' },
      select: { id: true, passwordHash: true },
    });
    expect(prisma.authSession.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        tokenHash: expect.stringMatching(/^[a-f0-9]{64}$/),
        userId: user.id,
      }),
    });
  });

  it('does not authenticate an account with an invalid password', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: user.id,
      passwordHash: 'invalid-hash',
    });

    await expect(
      service.signInWithPassword({
        email: user.email,
        password: 'wrong-password',
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.authSession.create).not.toHaveBeenCalled();
  });

  it('accepts a valid invitation and stores a password hash', async () => {
    const gymId = 'gym-id';
    transaction.accountInvitation.findUnique.mockResolvedValue({
      id: 'invitation-id',
      email: 'trainer@example.com',
      displayName: 'Trainer',
      gymId,
      role: 'TRAINER',
      acceptedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
    });
    transaction.user.findUnique.mockResolvedValue(null);
    transaction.user.create.mockResolvedValue({ id: 'new-user-id' });

    await service.acceptInvitation({
      token: 'one-time-invitation-token',
      password: 'correct horse battery staple',
    });

    expect(transaction.accountInvitation.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: 'invitation-id',
          acceptedAt: null,
        }),
        data: { acceptedAt: expect.any(Date) },
      }),
    );
    expect(transaction.user.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        email: 'trainer@example.com',
        displayName: 'Trainer',
        passwordHash: expect.stringMatching(/^scrypt\$/),
        memberships: {
          create: {
            gymId,
            roles: { create: { role: 'TRAINER' } },
          },
        },
      }),
    });
  });
});
