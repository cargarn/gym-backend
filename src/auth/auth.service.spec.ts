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
    prisma.$transaction.mockImplementation(
      async (callback: (tx: typeof transaction) => Promise<string>) =>
        callback(transaction),
    );
    prisma.authIdentity.findUnique.mockResolvedValue(null);
    prisma.authSession.create.mockResolvedValue({});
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

  it('rejects expired or unknown session tokens', async () => {
    prisma.authSession.findFirst.mockResolvedValue(null);

    await expect(
      service.authenticateSession('unknown-session'),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });
});
