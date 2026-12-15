import { redact } from "./logger";

describe("log redaction", () => {
  it("hides phone numbers but keeps the last 3 digits", () => {
    expect(redact("sent to +966 55 123 4567 ok")).toBe("sent to *************567 ok");
    expect(redact("call 0551234567")).toBe("call *******567");
  });
  it("leaves codes, times and short numbers alone", () => {
    expect(redact("TKT-2026-001 at 05:53, 2× bearing, 32A")).toBe("TKT-2026-001 at 05:53, 2× bearing, 32A");
  });
});
