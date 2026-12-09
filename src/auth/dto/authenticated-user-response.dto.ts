import { ApiProperty } from '@nestjs/swagger';
import {
  MembershipRole,
  PlatformRole,
  UserTier,
} from '../../generated/prisma/enums.js';

export class AuthenticatedMembershipResponseDto {
  @ApiProperty({ type: String, format: 'uuid' })
  gymId!: string;

  @ApiProperty({ type: String, enum: MembershipRole, isArray: true })
  roles!: MembershipRole[];
}

export class AuthenticatedUserResponseDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string;

  @ApiProperty({ type: String, format: 'email' })
  email!: string;

  @ApiProperty({ type: String })
  displayName!: string;

  @ApiProperty({ type: String, enum: UserTier })
  tier!: UserTier;

  @ApiProperty({ type: String, enum: PlatformRole, isArray: true })
  platformRoles!: PlatformRole[];

  @ApiProperty({ type: () => [AuthenticatedMembershipResponseDto] })
  memberships!: AuthenticatedMembershipResponseDto[];
}

export class AuthenticatedUserEnvelopeResponseDto {
  @ApiProperty({ type: () => AuthenticatedUserResponseDto })
  user!: AuthenticatedUserResponseDto;
}

export class InvitationAcceptedResponseDto {
  @ApiProperty({ type: Boolean })
  accepted!: boolean;
}
