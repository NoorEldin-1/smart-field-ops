import parts from "../../prisma/seed/parts.json";
import { matchPart, normalise } from "./part-matcher";

const catalogue = parts.map((p) => ({ ...p, id: p.sku }));
const ask = (search: string, category = "ELECTRICAL") =>
  matchPart({ search, category: category as never, quantity: 1, reason: "" }, catalogue);

describe("matchPart", () => {
  it("normalises units", () => {
    expect(normalise("32 Amp breaker")).toBe("32a breaker");
    expect(normalise("16mm² lug")).toBe("16mm lug");
  });
  it("never matches a 32A request to a 16A breaker", () => {
    expect(ask("32 amp breaker").part?.sku).toBe("EL-BRK-32A");
    expect(ask("16A circuit breaker").part?.sku).toBe("EL-BRK-16A");
  });
  it("returns no match when the rating exists nowhere", () => {
    expect(ask("40A circuit breaker").part).toBeNull();
  });
  it("returns no match below 0.5", () => {
    expect(ask("busbar comb connector").part).toBeNull();
  });
  it("matches Arabic names and worker slang", () => {
    expect(ask("رولمان", "HVAC").part?.sku).toBe("HV-BRG-6309");
    expect(ask("condensate pump", "HVAC").part?.sku).toBe("HV-CDP-01");
    expect(ask("pipe repair clamp 50mm", "PLUMBING").part?.sku).toBe("PL-CLP-50");
    expect(ask("cable lug 16mm").part?.sku).toBe("EL-LUG-16");
  });
});
