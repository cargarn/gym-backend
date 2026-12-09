import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class GoogleSignInDto {
  @ApiProperty({
    type: String,
    description: 'Google Identity Services ID token.',
  })
  @IsString()
  @MinLength(20)
  @MaxLength(10000)
  idToken!: string;
}
