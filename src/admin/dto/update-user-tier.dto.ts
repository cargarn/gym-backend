import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { UserTier } from '../../generated/prisma/enums.js';

export class UpdateUserTierDto {
  @ApiProperty({ enum: UserTier })
  @IsEnum(UserTier)
  tier!: UserTier;
}
