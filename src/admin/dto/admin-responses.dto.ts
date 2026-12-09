import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  MembershipRole,
  PlatformRole,
  UserTier,
  WeightUnit,
} from '../../generated/prisma/enums.js';

export class AdminGymResponseDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string;

  @ApiProperty({ type: String })
  name!: string;

  @ApiProperty({ type: String })
  slug!: string;

  @ApiProperty({ type: String, nullable: true })
  brandName!: string | null;

  @ApiProperty({ type: String, nullable: true })
  logoUrl!: string | null;

  @ApiProperty({ type: String, enum: WeightUnit })
  defaultWeightUnit!: WeightUnit;

  @ApiPropertyOptional({ type: Number })
  membershipCount?: number;
}

export class AdminUserMembershipResponseDto {
  @ApiProperty({ type: String, format: 'uuid' })
  gymId!: string;

  @ApiProperty({ type: String })
  gymName!: string;

  @ApiProperty({ type: String, enum: MembershipRole, isArray: true })
  roles!: MembershipRole[];
}

export class AdminUserResponseDto {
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

  @ApiProperty({ type: () => [AdminUserMembershipResponseDto] })
  memberships!: AdminUserMembershipResponseDto[];
}

export class AdminUserTierResponseDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string;

  @ApiProperty({ type: String, format: 'email' })
  email!: string;

  @ApiProperty({ type: String })
  displayName!: string;

  @ApiProperty({ type: String, enum: UserTier })
  tier!: UserTier;
}

export class AccountInvitationResponseDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string;

  @ApiProperty({ type: String, format: 'email' })
  email!: string;

  @ApiProperty({ type: String })
  displayName!: string;

  @ApiProperty({ type: String, format: 'uuid' })
  gymId!: string;

  @ApiProperty({ type: String })
  gymName!: string;

  @ApiProperty({ type: String, enum: MembershipRole })
  role!: MembershipRole;

  @ApiProperty({ type: String, format: 'date-time' })
  expiresAt!: Date;

  @ApiProperty({
    type: String,
    description: 'One-time invitation secret. Only returned when created.',
  })
  token!: string;
}

export class AccountProvisionResponseDto {
  @ApiProperty({ type: Boolean })
  accountAlreadyExists!: boolean;

  @ApiProperty({ type: () => AccountInvitationResponseDto, nullable: true })
  invitation!: AccountInvitationResponseDto | null;
}
