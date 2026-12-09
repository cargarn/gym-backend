import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { hashPassword } from '../src/auth/password-hasher.js';

describe('HealthController (e2e)', () => {
  let app: INestApplication<App>;
  const prisma = {
    $connect: vi.fn(),
    $disconnect: vi.fn(),
    $queryRaw: vi.fn(),
    authSession: {
      create: vi.fn(),
      findFirst: vi.fn(),
    },
    platformRoleGrant: {
      findUnique: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
    },
    gym: {
      create: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn(),
    },
    accountInvitation: {
      create: vi.fn(),
    },
    membership: {
      create: vi.fn(),
      findUnique: vi.fn(),
    },
    membershipRoleGrant: {
      create: vi.fn(),
      findUnique: vi.fn(),
    },
  };

  beforeEach(async () => {
    prisma.$queryRaw.mockResolvedValue([{ result: 1 }]);
    prisma.authSession.create.mockReset();
    prisma.authSession.findFirst.mockReset();
    prisma.platformRoleGrant.findUnique.mockReset();
    prisma.user.findUnique.mockReset();
    prisma.user.findMany.mockReset();
    prisma.gym.create.mockReset();
    prisma.gym.findMany.mockReset();
    prisma.gym.findUnique.mockReset();
    prisma.accountInvitation.create.mockReset();
    prisma.membership.create.mockReset();
    prisma.membership.findUnique.mockReset();
    prisma.membershipRoleGrant.create.mockReset();
    prisma.membershipRoleGrant.findUnique.mockReset();

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    await app.init();
  });

  it('GET /api/v1/health', () => {
    return request(app.getHttpServer())
      .get('/api/v1/health')
      .expect(200)
      .expect({ status: 'ok' });
  });

  it('GET /api/v1/health/ready', () => {
    return request(app.getHttpServer())
      .get('/api/v1/health/ready')
      .expect(200)
      .expect({ status: 'ok', database: 'connected' });
  });

  it('requires a session for the current-user endpoint', () => {
    return request(app.getHttpServer()).get('/api/v1/auth/me').expect(401);
  });

  it('requires authentication before gym administration', () => {
    return request(app.getHttpServer())
      .post('/api/v1/admin/gyms')
      .send({ name: 'New Gym', slug: 'new-gym' })
      .expect(401);
  });

  it('authenticates the manually provisioned SuperAdmin with a password', async () => {
    const password = 'correct horse battery staple';
    const passwordHash = await hashPassword(password);
    prisma.user.findUnique
      .mockResolvedValueOnce({ id: 'admin-id', passwordHash })
      .mockResolvedValueOnce({
        id: 'admin-id',
        email: 'admin@example.com',
        displayName: 'Platform administrator',
        tier: 'NORMAL',
        platformRoleGrants: [{ role: 'SUPER_ADMIN' }],
        memberships: [],
      });

    await request(app.getHttpServer())
      .post('/api/v1/auth/password')
      .send({ email: 'ADMIN@example.com', password })
      .expect(201)
      .expect(({ body, headers }) => {
        expect(body.user.platformRoles).toEqual(['SUPER_ADMIN']);
        expect(headers['set-cookie'][0]).toContain('gym_session=');
      });
  });

  it('rejects state-changing requests from an untrusted browser origin', () => {
    return request(app.getHttpServer())
      .post('/api/v1/auth/google')
      .set('Origin', 'https://untrusted.example')
      .send({ idToken: 'invalid-test-token' })
      .expect(403);
  });

  it('allows only the SuperAdmin to create gyms', async () => {
    prisma.authSession.findFirst.mockResolvedValue({
      id: 'session-id',
      userId: 'admin-id',
    });
    prisma.user.findUnique.mockResolvedValue({
      id: 'admin-id',
      email: 'admin@example.com',
      displayName: 'Platform administrator',
      tier: 'NORMAL',
      platformRoleGrants: [{ role: 'SUPER_ADMIN' }],
      memberships: [],
    });
    prisma.gym.create.mockResolvedValue({
      id: 'gym-id',
      name: 'New Gym',
      slug: 'new-gym',
    });

    await request(app.getHttpServer())
      .post('/api/v1/admin/gyms')
      .set('Cookie', 'gym_session=valid-test-token')
      .send({ name: 'New Gym', slug: 'new-gym' })
      .expect(201)
      .expect({ id: 'gym-id', name: 'New Gym', slug: 'new-gym' });
  });

  it('lists platform users and gyms for the SuperAdmin', async () => {
    prisma.authSession.findFirst.mockResolvedValue({
      id: 'session-id',
      userId: 'admin-id',
    });
    prisma.user.findUnique.mockResolvedValue({
      id: 'admin-id',
      email: 'admin@example.com',
      displayName: 'Platform administrator',
      tier: 'NORMAL',
      platformRoleGrants: [{ role: 'SUPER_ADMIN' }],
      memberships: [],
    });
    prisma.gym.findMany.mockResolvedValue([
      {
        id: 'gym-id',
        name: 'Northside Strength',
        slug: 'northside-strength',
        brandName: null,
        logoUrl: null,
        defaultWeightUnit: 'KG',
        _count: { memberships: 3 },
      },
    ]);
    prisma.user.findMany.mockResolvedValue([
      {
        id: 'member-id',
        email: 'member@example.com',
        displayName: 'Member',
        tier: 'NORMAL',
        platformRoleGrants: [],
        memberships: [
          {
            gymId: 'gym-id',
            gym: { name: 'Northside Strength' },
            roles: [{ role: 'MEMBER' }],
          },
        ],
      },
    ]);

    await request(app.getHttpServer())
      .get('/api/v1/admin/gyms')
      .set('Cookie', 'gym_session=valid-test-token')
      .expect(200)
      .expect([
        {
          id: 'gym-id',
          name: 'Northside Strength',
          slug: 'northside-strength',
          brandName: null,
          logoUrl: null,
          defaultWeightUnit: 'KG',
          membershipCount: 3,
        },
      ]);

    await request(app.getHttpServer())
      .get('/api/v1/admin/users')
      .set('Cookie', 'gym_session=valid-test-token')
      .expect(200)
      .expect([
        {
          id: 'member-id',
          email: 'member@example.com',
          displayName: 'Member',
          tier: 'NORMAL',
          platformRoles: [],
          memberships: [
            {
              gymId: 'gym-id',
              gymName: 'Northside Strength',
              roles: ['MEMBER'],
            },
          ],
        },
      ]);
  });

  it('denies gym creation to a signed-in non-SuperAdmin', async () => {
    prisma.authSession.findFirst.mockResolvedValue({
      id: 'session-id',
      userId: 'member-id',
    });
    prisma.user.findUnique.mockResolvedValue({
      id: 'member-id',
      email: 'member@example.com',
      displayName: 'Member',
      tier: 'NORMAL',
      platformRoleGrants: [],
      memberships: [{ gymId: 'gym-id', roles: [{ role: 'GYM_ADMIN' }] }],
    });

    await request(app.getHttpServer())
      .post('/api/v1/admin/gyms')
      .set('Cookie', 'gym_session=valid-test-token')
      .send({ name: 'New Gym', slug: 'new-gym' })
      .expect(403);
  });

  it('denies account listing to a signed-in non-SuperAdmin', async () => {
    prisma.authSession.findFirst.mockResolvedValue({
      id: 'session-id',
      userId: 'member-id',
    });
    prisma.user.findUnique.mockResolvedValue({
      id: 'member-id',
      email: 'member@example.com',
      displayName: 'Member',
      tier: 'NORMAL',
      platformRoleGrants: [],
      memberships: [],
    });

    await request(app.getHttpServer())
      .get('/api/v1/admin/users')
      .set('Cookie', 'gym_session=valid-test-token')
      .expect(403);
  });

  it('lets the SuperAdmin create a one-time gym account invitation', async () => {
    const gymId = '11111111-1111-4111-8111-111111111111';
    prisma.authSession.findFirst.mockResolvedValue({
      id: 'session-id',
      userId: 'admin-id',
    });
    prisma.user.findUnique
      .mockResolvedValueOnce({
        id: 'admin-id',
        email: 'admin@example.com',
        displayName: 'Platform administrator',
        tier: 'NORMAL',
        platformRoleGrants: [{ role: 'SUPER_ADMIN' }],
        memberships: [],
      })
      .mockResolvedValueOnce(null);
    prisma.gym.findUnique.mockResolvedValue({
      id: gymId,
      name: 'Northside Strength',
    });
    prisma.accountInvitation.create.mockImplementation(({ data }) =>
      Promise.resolve({
        id: '22222222-2222-4222-8222-222222222222',
        email: data.email,
        displayName: data.displayName,
        gymId: data.gymId,
        role: data.role,
        expiresAt: data.expiresAt,
      }),
    );

    await request(app.getHttpServer())
      .post(`/api/v1/admin/gyms/${gymId}/invitations`)
      .set('Cookie', 'gym_session=valid-test-token')
      .send({
        email: 'trainer@example.com',
        displayName: 'Trainer',
        role: 'TRAINER',
      })
      .expect(201)
      .expect(({ body }) => {
        expect(body.accountAlreadyExists).toBe(false);
        expect(body.invitation).toEqual(
          expect.objectContaining({
            email: 'trainer@example.com',
            displayName: 'Trainer',
            gymId,
            gymName: 'Northside Strength',
            role: 'TRAINER',
            token: expect.any(String),
          }),
        );
      });
  });

  it('does not let a trainer invite another trainer', async () => {
    const gymId = '11111111-1111-4111-8111-111111111111';
    prisma.authSession.findFirst.mockResolvedValue({
      id: 'session-id',
      userId: 'trainer-id',
    });
    prisma.user.findUnique.mockResolvedValue({
      id: 'trainer-id',
      email: 'trainer@example.com',
      displayName: 'Trainer',
      tier: 'NORMAL',
      platformRoleGrants: [],
      memberships: [{ gymId, roles: [{ role: 'TRAINER' }] }],
    });

    await request(app.getHttpServer())
      .post(`/api/v1/admin/gyms/${gymId}/invitations`)
      .set('Cookie', 'gym_session=valid-test-token')
      .send({
        email: 'another-trainer@example.com',
        displayName: 'Another Trainer',
        role: 'TRAINER',
      })
      .expect(403);
    expect(prisma.accountInvitation.create).not.toHaveBeenCalled();
  });

  afterEach(async () => {
    await app.close();
  });
});
