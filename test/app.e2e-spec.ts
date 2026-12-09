import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('HealthController (e2e)', () => {
  let app: INestApplication<App>;
  const prisma = {
    $connect: vi.fn(),
    $disconnect: vi.fn(),
    $queryRaw: vi.fn(),
    authSession: {
      findFirst: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
    },
    gym: {
      create: vi.fn(),
    },
  };

  beforeEach(async () => {
    prisma.$queryRaw.mockResolvedValue([{ result: 1 }]);
    prisma.authSession.findFirst.mockReset();
    prisma.user.findUnique.mockReset();
    prisma.gym.create.mockReset();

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

  afterEach(async () => {
    await app.close();
  });
});
