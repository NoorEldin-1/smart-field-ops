import { ConsoleLogger } from "@nestjs/common";

// Phone numbers (Saudi and international formats) never reach the logs.
const PHONE = /(?:\+|00)?\d[\d\s-]{7,}\d/g;
export const redact = (v: unknown): unknown => (typeof v === "string" ? v.replace(PHONE, (m) => `${"*".repeat(Math.max(0, m.length - 3))}${m.slice(-3)}`) : v);

export class RedactingLogger extends ConsoleLogger {
  log(message: unknown, ...rest: unknown[]) {
    super.log(redact(message), ...rest.map(redact));
  }
  warn(message: unknown, ...rest: unknown[]) {
    super.warn(redact(message), ...rest.map(redact));
  }
  error(message: unknown, ...rest: unknown[]) {
    super.error(redact(message), ...rest.map(redact));
  }
  debug(message: unknown, ...rest: unknown[]) {
    super.debug(redact(message), ...rest.map(redact));
  }
}
