/**
 * Detector evaluation against its own simulator: random healthy and faulty machine-days.
 * Prints recall, precision and false alarms per machine-day. These are simulator results,
 * not real-world accuracy. Run: pnpm --filter api eval:detector [days]
 */
import { writeFileSync } from "fs";
import type { AssetType } from "@sfo/shared";
import { detect } from "../src/detector/detect";
import { windowOf } from "../src/detector/sim-window";
import { FAULTS } from "../src/simulator/faults";

const DAYS = Number(process.argv[2] ?? 180);
const TYPES: AssetType[] = ["CHILLER", "CRAC", "AHU", "PUMP"];
let seed = 20261215;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const pick = <T>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];

let tp = 0, fn = 0, fp = 0, tn = 0, wrongPattern = 0;
const misses: string[] = [];
const start = Date.UTC(2026, 10, 1);
for (let d = 0; d < DAYS; d++) {
  const type = pick(TYPES);
  const now = start + d * 86_400_000 + Math.floor(rnd() * 24) * 3_600_000 + Math.floor(rnd() * 12) * 300_000;
  const faults = Object.values(FAULTS).filter((f) => f.types.includes(type) && !f.stuck && !f.loadFloor && f.id !== "hidden_leak" && f.id !== "leak_rope_wet");
  const faulty = rnd() < 0.5;
  const fault = faulty ? pick(faults) : null;
  const w = windowOf(type, fault ? [{ def: fault, startedAt: new Date(now - 15 * 60_000), rampMinutes: 10 }] : [], now);
  const machine = detect(w, new Map()).filter((f) => f.kind === "MACHINE" && f.level !== "WATCH");
  if (fault) {
    if (machine.length) {
      tp++;
      if (!machine.some((f) => f.pattern === fault.pattern)) wrongPattern++;
    } else {
      fn++;
      misses.push(`${type} ${fault.id} @ ${new Date(now).toISOString()}`);
    }
  } else if (machine.length) fp++;
  else tn++;
}
const recall = tp / Math.max(1, tp + fn);
const precision = tp / Math.max(1, tp + fp);
const result = {
  machineDays: DAYS, faultsStarted: tp + fn, found: tp, missed: fn, falseAlarms: fp, wrongPattern,
  recall: Number((recall * 100).toFixed(1)), precision: Number((precision * 100).toFixed(1)),
  falseAlarmsPerMachineDay: Number((fp / DAYS).toFixed(3)), misses,
};
console.log(JSON.stringify(result, null, 2));
writeFileSync("detector-eval.json", JSON.stringify(result, null, 2));
if (recall < 0.95 || precision < 0.98) process.exitCode = 1;
