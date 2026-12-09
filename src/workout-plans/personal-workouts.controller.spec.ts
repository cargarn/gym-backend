import { NotFoundException } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service.js';
import { PersonalWorkoutsController } from './personal-workouts.controller.js';

describe('PersonalWorkoutsController', () => {
  const prisma = {
    workoutPlan: {
      create: vi.fn(),
      findMany: vi.fn(),
    },
    workoutSession: {
      findFirst: vi.fn(),
    },
    workoutCompletion: {
      create: vi.fn(),
    },
  };
  let controller: PersonalWorkoutsController;
  const request = {
    authUser: {
      id: 'owner-id',
    },
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [PersonalWorkoutsController],
      providers: [{ provide: PrismaService, useValue: prisma }],
    }).compile();

    controller = module.get(PersonalWorkoutsController);
  });

  it('creates a routine owned by the signed-in user and outside any gym', async () => {
    prisma.workoutPlan.create.mockResolvedValue({ id: 'plan-id' });

    await controller.createOwnWorkout(
      {
        name: 'My routine',
        sessions: [
          {
            name: 'Session A',
            exercises: [{ name: 'Squat', sets: 3, reps: '8' }],
          },
        ],
      },
      request as never,
    );

    expect(prisma.workoutPlan.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          createdByUserId: request.authUser.id,
          gymId: null,
          createdByMembershipId: null,
        }),
      }),
    );
  });

  it('prevents a user from completing a session in another user’s routine', async () => {
    prisma.workoutSession.findFirst.mockResolvedValue(null);

    await expect(
      controller.completeOwnSession(
        'other-plan-id',
        'other-session-id',
        request as never,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.workoutCompletion.create).not.toHaveBeenCalled();
  });

  it('records a personal completion without a trainer assignment', async () => {
    prisma.workoutSession.findFirst.mockResolvedValue({ id: 'session-id' });
    prisma.workoutCompletion.create.mockResolvedValue({ id: 'completion-id' });

    await controller.completeOwnSession(
      'plan-id',
      'session-id',
      request as never,
    );

    expect(prisma.workoutCompletion.create).toHaveBeenCalledWith({
      data: {
        userId: request.authUser.id,
        sessionId: 'session-id',
      },
    });
  });
});
