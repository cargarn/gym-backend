import {
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBody,
  ApiCreatedResponse,
  ApiParam,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { createHash, randomBytes } from 'node:crypto';
import { MembershipRole, PlatformRole } from '../generated/prisma/enums.js';
import type { AuthenticatedRequest } from '../auth/auth.types.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  AccountProvisionResponseDto,
  AdminGymResponseDto,
  AdminUserResponseDto,
  AdminUserTierResponseDto,
} from './dto/admin-responses.dto.js';
import { CreateAccountInvitationDto } from './dto/create-account-invitation.dto.js';
import { CreateGymDto } from './dto/create-gym.dto.js';
import { UpdateUserTierDto } from './dto/update-user-tier.dto.js';
import { SuperAdminGuard } from './super-admin.guard.js';

@ApiTags('admin')
@Controller('admin')
export class AdminController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('gyms')
  @UseGuards(SuperAdminGuard)
  @ApiOkResponse({ type: [AdminGymResponseDto] })
  async listGyms() {
    const gyms = await this.prisma.gym.findMany({
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        slug: true,
        brandName: true,
        logoUrl: true,
        defaultWeightUnit: true,
        _count: { select: { memberships: true } },
      },
    });

    return gyms.map(({ _count, ...gym }) => ({
      ...gym,
      membershipCount: _count.memberships,
    }));
  }

  @Get('users')
  @UseGuards(SuperAdminGuard)
  @ApiOkResponse({ type: [AdminUserResponseDto] })
  async listUsers() {
    const users = await this.prisma.user.findMany({
      orderBy: { email: 'asc' },
      select: {
        id: true,
        email: true,
        displayName: true,
        tier: true,
        platformRoleGrants: { select: { role: true } },
        memberships: {
          select: {
            gymId: true,
            gym: { select: { name: true } },
            roles: { select: { role: true } },
          },
        },
      },
    });

    return users.map(({ platformRoleGrants, memberships, ...user }) => ({
      ...user,
      platformRoles: platformRoleGrants.map(({ role }) => role),
      memberships: memberships.map(({ gymId, gym, roles }) => ({
        gymId,
        gymName: gym.name,
        roles: roles.map(({ role }) => role),
      })),
    }));
  }

  @Post('gyms')
  @UseGuards(SuperAdminGuard)
  @ApiBody({ type: CreateGymDto })
  @ApiCreatedResponse({ type: AdminGymResponseDto })
  createGym(@Body() body: CreateGymDto) {
    return this.prisma.gym.create({
      data: {
        name: body.name.trim(),
        slug: body.slug.trim().toLowerCase(),
      },
    });
  }

  @Patch('users/:userId/tier')
  @UseGuards(SuperAdminGuard)
  @ApiParam({ name: 'userId', type: String, format: 'uuid' })
  @ApiBody({ type: UpdateUserTierDto })
  @ApiOkResponse({ type: AdminUserTierResponseDto })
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

  @Post('gyms/:gymId/invitations')
  @ApiParam({ name: 'gymId', type: String, format: 'uuid' })
  @ApiBody({ type: CreateAccountInvitationDto })
  @ApiCreatedResponse({ type: AccountProvisionResponseDto })
  async inviteGymAccount(
    @Param('gymId', ParseUUIDPipe) gymId: string,
    @Body() body: CreateAccountInvitationDto,
    @Req() request: AuthenticatedRequest,
  ): Promise<AccountProvisionResponseDto> {
    this.assertCanInvite(request, gymId, body.role);

    const gym = await this.prisma.gym.findUnique({
      where: { id: gymId },
      select: { id: true, name: true },
    });
    if (!gym) {
      throw new NotFoundException('Gym was not found.');
    }

    const email = body.email.trim().toLowerCase();
    const existingUser = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existingUser) {
      const membership = await this.prisma.membership.findUnique({
        where: { gymId_userId: { gymId, userId: existingUser.id } },
        select: { id: true },
      });

      if (membership) {
        const roleGrant = await this.prisma.membershipRoleGrant.findUnique({
          where: {
            membershipId_role: {
              membershipId: membership.id,
              role: body.role,
            },
          },
          select: { role: true },
        });
        if (roleGrant) {
          throw new ConflictException(
            'This account already has the selected role in this gym.',
          );
        }

        await this.prisma.membershipRoleGrant.create({
          data: { membershipId: membership.id, role: body.role },
        });
      } else {
        await this.prisma.membership.create({
          data: {
            gymId,
            userId: existingUser.id,
            roles: { create: { role: body.role } },
          },
        });
      }

      return { accountAlreadyExists: true, invitation: null };
    }

    const token = randomBytes(32).toString('base64url');
    const invitation = await this.prisma.accountInvitation.create({
      data: {
        email,
        displayName: body.displayName.trim(),
        gymId,
        role: body.role,
        tokenHash: this.hashInvitationToken(token),
        createdByUserId: request.authUser.id,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
      select: {
        id: true,
        email: true,
        displayName: true,
        gymId: true,
        role: true,
        expiresAt: true,
      },
    });

    return {
      accountAlreadyExists: false,
      invitation: { ...invitation, gymName: gym.name, token },
    };
  }

  private assertCanInvite(
    request: AuthenticatedRequest,
    gymId: string,
    targetRole: MembershipRole,
  ): void {
    if (
      request.authUser.platformRoles.includes(PlatformRole.SUPER_ADMIN)
    ) {
      return;
    }

    const membership = request.authUser.memberships.find(
      ({ gymId: memberGymId }) => memberGymId === gymId,
    );
    const canManageGym = membership?.roles.includes(MembershipRole.GYM_ADMIN);
    const canManageUsers = membership?.roles.includes(MembershipRole.TRAINER);
    const allowedRoles: MembershipRole[] = canManageGym
      ? [MembershipRole.TRAINER, MembershipRole.MEMBER]
      : canManageUsers
        ? [MembershipRole.MEMBER]
        : [];

    if (!allowedRoles.includes(targetRole)) {
      throw new ForbiddenException(
        'You do not have permission to invite this account role.',
      );
    }
  }

  private hashInvitationToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
