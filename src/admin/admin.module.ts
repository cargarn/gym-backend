import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AdminController } from './admin.controller.js';
import { SuperAdminGuard } from './super-admin.guard.js';

@Module({
  imports: [PrismaModule],
  controllers: [AdminController],
  providers: [SuperAdminGuard],
})
export class AdminModule {}
