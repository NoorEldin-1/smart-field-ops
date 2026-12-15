import { HEALTH_COLOR } from "@/lib/pulse";

/** Health ring from the reference: 54 px on cards, 120 px on the asset page. */
export function HealthRing({ score, size = 54, label }: { score: number | null; size?: number; label: string }) {
  const big = size > 80;
  const r = big ? 50 : 22;
  const box = big ? 120 : 54;
  const stroke = big ? 10 : 5;
  const c = 2 * Math.PI * r;
  const v = score ?? 0;
  return (
    <svg className="ring" viewBox={`0 0 ${box} ${box}`} width={size} height={size} role="img" aria-label={label}>
      <circle cx={box / 2} cy={box / 2} r={r} fill="none" stroke="#E3E5DC" strokeWidth={stroke} />
      {score != null && (
        <circle
          cx={box / 2}
          cy={box / 2}
          r={r}
          fill="none"
          stroke={HEALTH_COLOR(score)}
          strokeWidth={stroke}
          strokeDasharray={`${(v / 100) * c} ${c}`}
          strokeLinecap="round"
          transform={`rotate(-90 ${box / 2} ${box / 2})`}
        />
      )}
      <text x={box / 2} y={big ? 68 : 32} textAnchor="middle" fontSize={big ? 30 : 14} fontWeight={big ? 500 : 600} fill="currentColor">
        {score ?? "?"}
      </text>
    </svg>
  );
}

/** Live sparkline from real values (the last readings of one signal). */
export function LiveSpark({ values, color, height = 44 }: { values: number[]; color: string; height?: number }) {
  if (values.length < 2) return <svg className="spark" viewBox="0 0 240 50" style={{ width: "100%", height }} aria-hidden="true" />;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || Math.abs(hi) * 0.05 || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * 240, 46 - ((v - lo) / span) * 40] as const);
  const d = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ");
  const last = pts[pts.length - 1];
  return (
    <svg className="spark" viewBox="0 0 240 50" style={{ width: "100%", height }} aria-hidden="true">
      <path d={`${d} L240 50 L0 50z`} fill={color} opacity=".08" />
      <path d={d} fill="none" stroke={color} strokeWidth="1.6" />
      <circle cx={last[0]} cy={last[1]} r="3" fill={color} />
    </svg>
  );
}
