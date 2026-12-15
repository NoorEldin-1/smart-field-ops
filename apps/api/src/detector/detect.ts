import { unusual } from "./baseline";
import { limits } from "./limits";
import { quality } from "./quality";
import { signatures } from "./signatures";
import { trend } from "./trend";
import { AssetWindow, Finding, RaisedMap } from "./types";

/**
 * Runs the five layers on one machine. Signals with a data-quality problem are left out of the
 * other layers (a broken sensor must not raise a machine alarm). A matched pattern explains its
 * signals, so their plain limit/unusual/trend findings are folded into it.
 */
export function detect(a: AssetWindow, raised: RaisedMap): Finding[] {
  const q = quality(a);
  const broken = new Set(q.map((f) => f.signal));
  const clean: AssetWindow = { ...a, sensors: a.sensors.filter((s) => !broken.has(s.signal)) };
  const sig = signatures(clean);
  const lim = limits(clean, raised);
  const explained = new Set(sig.flatMap((f) => f.signals));
  const limited = new Set(lim.map((f) => f.signal));
  const un = unusual(clean).filter((f) => !explained.has(f.signal!) && !limited.has(f.signal!));
  const tr = trend(clean).filter((f) => !explained.has(f.signal!) && !limited.has(f.signal!));
  return [...q, ...sig, ...lim.filter((f) => !explained.has(f.signal!)), ...un, ...tr];
}

const LEVEL_RANK = { WATCH: 0, WARNING: 1, CRITICAL: 2 } as const;

/** The finding an alert of this kind stands for: worst level, then strongest evidence, then patterns first. */
export function worst(findings: Finding[]): Finding | null {
  return (
    [...findings].sort(
      (x, y) => LEVEL_RANK[y.level] - LEVEL_RANK[x.level] || y.layer - x.layer || y.score - x.score,
    )[0] ?? null
  );
}
