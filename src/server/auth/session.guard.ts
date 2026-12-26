import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  Inject,
  Injectable,
  SetMetadata,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { PublicUser } from "../../api/users";
import { ApiException } from "../common/api-error";
import { SESSION_COOKIE, type CookieRequest } from "../common/cookies";
import { AUTH_PROVIDER, type AuthProvider } from "./auth.provider";

export const IS_PUBLIC_KEY = "isPublic";
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export interface AuthenticatedRequest extends CookieRequest {
  user?: PublicUser;
}

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(AUTH_PROVIDER) private readonly authProvider: AuthProvider
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = req.cookies?.[SESSION_COOKIE];
    if (!token) {
      throw new ApiException("unauthenticated", "Authentication required");
    }

    const user = await this.authProvider.resolveSession(token);
    if (!user) {
      throw new ApiException("unauthenticated", "Invalid or expired session");
    }

    req.user = user;
    return true;
  }
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): PublicUser => {
    const req = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!req.user) {
      throw new ApiException("unauthenticated", "Authentication required");
    }
    return req.user;
  }
);
