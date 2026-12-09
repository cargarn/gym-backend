import {
  Body,
  Controller,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateGymDto } from './dto/create-gym.dto.js';
import { UpdateUserTierDto } from './dto/update-user-tier.dto.js';
import { SuperAdminGuard } from './super-admin.guard.js';

@ApiTags('admin')
@UseGuards(SuperAdminGuard)
@Controller('admin')
export class AdminController {
  constructor(private readonly prisma: PrismaService) {}

  @Post('gyms')
  createGym(@Body() body: CreateGymDto) {
    return this.prisma.gym.create({
      data: {
        name: body.name.trim(),
        slug: body.slug.trim().toLowerCase(),
      },
    });
  }

  @Patch('users/:userId/tier')
  setUserTier(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() body: UpdateUserTierDto,
  ) {
    return this.prisma.user.update({
      where: { id: userId },
      data: { tier: body.tier },
      select: {
        id: true,
        email: true,
        displayName: true,
        tier: true,
      },
    });
  }
}
