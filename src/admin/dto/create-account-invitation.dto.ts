import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsEnum, IsString, MaxLength, MinLength } from 'class-validator';
import { MembershipRole } from '../../generated/prisma/enums.js';

export class CreateAccountInvitationDto {
  @ApiProperty({ type: String, format: 'email' })
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiProperty({ type: String, minLength: 1, maxLength: 120 })
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  displayName!: string;

  @ApiProperty({ type: String, enum: MembershipRole })
  @IsEnum(MembershipRole)
  role!: MembershipRole;
}
