import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
} from '@nestjs/common';
import { ApiBody, ApiParam, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedRequest } from '../auth/auth.types.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreatePersonalWorkoutDto } from './dto/create-personal-workout.dto.js';

@ApiTags('personal-workouts')
@Controller('workout-plans')
export class PersonalWorkoutsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('mine')
  listOwnWorkouts(@Req() request: AuthenticatedRequest) {
    return this.prisma.workoutPlan.findMany({
      where: {
        createdByUserId: request.authUser.id,
        gymId: null,
      },
      orderBy: { createdAt: 'desc' },
      include: {
        versions: {
          orderBy: { version: 'desc' },
          include: {
            sessions: {
              orderBy: { position: 'asc' },
              include: { exercises: { orderBy: { position: 'asc' } } },
            },
          },
        },
      },
    });
  }

  @Post('mine')
  @ApiBody({ type: () => CreatePersonalWorkoutDto })
  createOwnWorkout(
    @Body() body: CreatePersonalWorkoutDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.prisma.workoutPlan.create({
      data: {
        name: body.name.trim(),
        description: body.description?.trim(),
        gymId: null,
        createdByUserId: request.authUser.id,
        createdByMembershipId: null,
        versions: {
          create: {
            version: 1,
            sessions: {
              create: body.sessions.map((session, sessionIndex) => ({
                name: session.name.trim(),
                notes: session.notes?.trim(),
                position: sessionIndex,
                exercises: {
                  create: session.exercises.map((exercise, exerciseIndex) => ({
                    name: exercise.name.trim(),
                    sets: exercise.sets,
                    reps: exercise.reps.trim(),
                    instructions: exercise.instructions?.trim(),
                    position: exerciseIndex,
                  })),
                },
              })),
            },
          },
        },
      },
      include: {
        versions: {
          include: {
            sessions: {
              orderBy: { position: 'asc' },
              include: { exercises: { orderBy: { position: 'asc' } } },
            },
          },
        },
      },
    });
  }

  @Post(':planId/sessions/:sessionId/completions')
  @ApiParam({ name: 'planId' })
  @ApiParam({ name: 'sessionId' })
  async completeOwnSession(
    @Param('planId', ParseUUIDPipe) planId: string,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    const session = await this.prisma.workoutSession.findFirst({
      where: {
        id: sessionId,
        version: {
          workoutPlan: {
            id: planId,
            gymId: null,
            createdByUserId: request.authUser.id,
          },
        },
      },
      select: { id: true },
    });

    if (!session) {
      throw new NotFoundException('Workout session was not found.');
    }

    return this.prisma.workoutCompletion.create({
      data: {
        userId: request.authUser.id,
        sessionId: session.id,
      },
    });
  }
}
