import { describe, expect, it } from "vitest";
import { box, heroParts, miniSite, P, sparkPath } from "./engine";

describe("iso engine", () => {
  it("projects like the reference", () => {
    const [x, y] = P(0, 0, 1, 0, 0, 14);
    expect(x).toBeCloseTo(12.124, 3);
    expect(y).toBe(7);
  });
  it("draws three faces per box", () => {
    expect(box([0, 0], 0, 0, 0, 1, 1, 1).match(/<polygon/g)).toHaveLength(3);
  });
  it("builds the hero scene and site minis", () => {
    expect(heroParts().length).toBeGreaterThan(20);
    expect(miniSite("dc")).toContain("<svg");
  });
  it("sparklines are deterministic", () => {
    expect(sparkPath(3).d).toBe(sparkPath(3).d);
  });
});
