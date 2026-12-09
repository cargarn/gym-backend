import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { AuthService } from './auth.service.js';
import { IS_PUBLIC_ROUTE } from './public.decorator.js';

@Injectable()
export class SessionAuthGuard implements CanActivate {
  constructor(
    private readonly authService: AuthService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(
      IS_PUBLIC_ROUTE,
      [context.getHandler(), context.getClass()],
    );

    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request>();
    const token =
      request.cookies?.[this.authService.sessionCookieName] ??
      this.readCookieHeader(
        request.headers.cookie,
        this.authService.sessionCookieName,
      );

    if (!token) {
      throw new UnauthorizedException('Authentication is required.');
    }

    const session = await this.authService.authenticateSession(token);
    Object.assign(request, {
      authSessionId: session.id,
      authUser: session.user,
    });

    return true;
  }

  private readCookieHeader(
    header: string | undefined,
    cookieName: string,
  ): string | undefined {
    const prefix = `${cookieName}=`;
    const value = header
      ?.split(';')
      .map((cookie) => cookie.trim())
      .find((cookie) => cookie.startsWith(prefix))
      ?.slice(prefix.length);

    return value || undefined;
  }
}
