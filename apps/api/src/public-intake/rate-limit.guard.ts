import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable } from "@nestjs/common";
import type { Request } from "express";

/** In-memory fixed window: 5 public reports per minute per IP. */
@Injectable()
export class RateLimitGuard implements CanActivate {
  static limit = 5;
  static windowMs = 60_000;
  private static readonly hits = new Map<string, { start: number; count: number }>();

  /** Demo reset starts every device from zero. */
  static clear() {
    RateLimitGuard.hits.clear();
  }

  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<Request>();
    const ip = req.ip ?? req.socket.remoteAddress ?? "unknown";
    const now = Date.now();
    const h = RateLimitGuard.hits.get(ip);
    if (!h || now - h.start > RateLimitGuard.windowMs) {
      RateLimitGuard.hits.set(ip, { start: now, count: 1 });
      if (RateLimitGuard.hits.size > 10_000) RateLimitGuard.hits.clear();
      return true;
    }
    if (++h.count > RateLimitGuard.limit) {
      throw new HttpException("Too many reports. Please wait a minute.", HttpStatus.TOO_MANY_REQUESTS);
    }
    return true;
  }
}
