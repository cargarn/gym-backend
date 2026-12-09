import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AdminController } from '../src/admin/admin.controller.js';
import { SuperAdminGuard } from '../src/admin/super-admin.guard.js';
import { AuthController } from '../src/auth/auth.controller.js';
import { AuthService } from '../src/auth/auth.service.js';
import { HealthController } from '../src/health.controller.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { PersonalWorkoutsController } from '../src/workout-plans/personal-workouts.controller.js';

const module = await Test.createTestingModule({
  controllers: [
    AdminController,
    AuthController,
    HealthController,
    PersonalWorkoutsController,
  ],
  providers: [
    { provide: PrismaService, useValue: {} },
    { provide: AuthService, useValue: {} },
    SuperAdminGuard,
  ],
}).compile();
const app = module.createNestApplication({ logger: false });
app.setGlobalPrefix('api/v1');

const config = new DocumentBuilder()
  .setTitle('Gym Backend API')
  .setDescription('API for the gym workout and nutrition planning app.')
  .setVersion('1.0')
  .build();

process.stdout.write(
  `${JSON.stringify(SwaggerModule.createDocument(app, config), null, 2)}\n`,
);
await app.close();
