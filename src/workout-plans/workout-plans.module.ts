import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { PersonalWorkoutsController } from './personal-workouts.controller.js';

@Module({
  imports: [PrismaModule],
  controllers: [PersonalWorkoutsController],
})
export class WorkoutPlansModule {}
