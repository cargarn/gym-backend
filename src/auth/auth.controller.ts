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
import {
  ApiBody,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { AuthService } from './auth.service.js';
import type { AuthenticatedRequest } from './auth.types.js';
import {
  AuthenticatedUserEnvelopeResponseDto,
  InvitationAcceptedResponseDto,
} from './dto/authenticated-user-response.dto.js';
import { AcceptInvitationDto } from './dto/accept-invitation.dto.js';
import { GoogleSignInDto } from './dto/google-sign-in.dto.js';
import { PasswordSignInDto } from './dto/password-sign-in.dto.js';
import { Public } from './public.decorator.js';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('google')
  @ApiBody({ type: GoogleSignInDto })
  @ApiCreatedResponse({ type: AuthenticatedUserEnvelopeResponseDto })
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

  @Public()
  @Post('password')
  @ApiBody({ type: PasswordSignInDto })
  @ApiCreatedResponse({ type: AuthenticatedUserEnvelopeResponseDto })
  async signInWithPassword(
    @Body() body: PasswordSignInDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.authService.signInWithPassword(body);
    response.cookie(
      this.authService.sessionCookieName,
      result.token,
      this.authService.sessionCookieOptions,
    );

    return { user: result.user };
  }

  @Public()
  @Post('invitations/accept')
  @HttpCode(HttpStatus.OK)
  @ApiBody({ type: AcceptInvitationDto })
  @ApiOkResponse({ type: InvitationAcceptedResponseDto })
  async acceptInvitation(@Body() body: AcceptInvitationDto) {
    await this.authService.acceptInvitation(body);
    return { accepted: true };
  }

  @Get('me')
  @ApiOkResponse({ type: AuthenticatedUserEnvelopeResponseDto })
  getCurrentUser(@Req() request: AuthenticatedRequest) {
    return { user: request.authUser };
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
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
