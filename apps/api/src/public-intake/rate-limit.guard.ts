import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable } from "@nestjs/common";
import type { Request } from "express";

/** In-memory fixed window: 5 public reports per minute per IP. */
@Injectable()
export class RateLimitGuard implements CanActivate {
  static limit = 5;
  static windowMs = 60_000;
  private readonly hits = new Map<string, { start: number; count: number }>();

  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<Request>();
    const ip = req.ip ?? req.socket.remoteAddress ?? "unknown";
    const now = Date.now();
    const h = this.hits.get(ip);
    if (!h || now - h.start > RateLimitGuard.windowMs) {
      this.hits.set(ip, { start: now, count: 1 });
      if (this.hits.size > 10_000) this.hits.clear();
      return true;
    }
    if (++h.count > RateLimitGuard.limit) {
      throw new HttpException("Too many reports. Please wait a minute.", HttpStatus.TOO_MANY_REQUESTS);
    }
    return true;
  }
}
