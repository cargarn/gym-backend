import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { AuthService } from './auth.service.js';
import type { AuthenticatedRequest } from './auth.types.js';
import { GoogleSignInDto } from './dto/google-sign-in.dto.js';
import { Public } from './public.decorator.js';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('google')
  async signInWithGoogle(
    @Body() body: GoogleSignInDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.authService.signInWithGoogle(body.idToken);
    response.cookie(
      this.authService.sessionCookieName,
      result.token,
      this.authService.sessionCookieOptions,
    );

    return { user: result.user };
  }

  @Get('me')
  getCurrentUser(@Req() request: AuthenticatedRequest) {
    return { user: request.authUser };
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async signOut(
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.authService.revokeSession(
      request.authSessionId,
      request.authUser.id,
    );
    response.clearCookie(this.authService.sessionCookieName, {
      httpOnly: true,
      secure: this.authService.sessionCookieOptions.secure,
      sameSite: 'lax',
      path: '/',
    });
  }
}
