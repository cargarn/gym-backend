import { Test, TestingModule } from '@nestjs/testing';
import { ServiceUnavailableException } from '@nestjs/common';
import { HealthController } from './health.controller.js';
import { PrismaService } from './prisma/prisma.service.js';

describe('HealthController', () => {
  let controller: HealthController;
  const prisma = {
    $queryRaw: vi.fn(),
  };

  beforeEach(async () => {
    prisma.$queryRaw.mockResolvedValue([{ result: 1 }]);

    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [{ provide: PrismaService, useValue: prisma }],
    }).compile();

    controller = module.get<HealthController>(HealthController);
  });

  it('returns the API liveness status', () => {
    expect(controller.getHealth()).toEqual({ status: 'ok' });
  });

  it('reports database readiness', async () => {
    await expect(controller.getReadiness()).resolves.toEqual({
      status: 'ok',
      database: 'connected',
    });
  });

  it('returns service unavailable when the database query fails', async () => {
    prisma.$queryRaw.mockRejectedValueOnce(new Error('connection failed'));

    await expect(controller.getReadiness()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
