import {
  createParamDecorator,
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { verifyServiceToken } from "@dosinex/shared/service-token";
import type { Request } from "express";
import { AppConfig } from "../config/app-config.js";

/** Who a request is for, as the web server vouched with its signed token. */
export type Caller = { email: string };

type WithCaller = Request & { caller?: Caller };

/**
 * Every endpoint behind this guard needs a valid token from the web server naming a signed-in person. Anything else
 * gets the same 401, so nothing is learned from trying.
 */
@Injectable()
export class ServiceAuthGuard implements CanActivate {
  constructor(@Inject(AppConfig) private readonly config: AppConfig) {}

  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<WithCaller>();
    const header = req.headers.authorization ?? "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : "";
    const claims = verifyServiceToken(token, this.config.env.INTERNAL_API_SECRET);
    if (!claims || !claims.sub) throw new UnauthorizedException();
    req.caller = { email: claims.sub };
    return true;
  }
}

export const CurrentCaller = createParamDecorator((_: unknown, ctx: ExecutionContext): Caller => {
  const caller = ctx.switchToHttp().getRequest<WithCaller>().caller;
  if (!caller) throw new UnauthorizedException();
  return caller;
});
