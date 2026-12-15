"use client";
import { useLocale, useTranslations } from "next-intl";
import { Area, ComposedChart, Line, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { ReadingsDto, SensorDto } from "@/lib/pulse";

interface Row {
  t: number;
  value?: number;
  band?: [number, number];
  forecast?: number;
}

/** Reading line, usual range band, warning and critical lines, alert shading and the forecast. */
export function SignalChart({ data, sensor }: { data: ReadingsDto; sensor: SensorDto }) {
  const t = useTranslations("assets.chart");
  const locale = useLocale();
  const rows: Row[] = data.points.map((p) => ({ t: Date.parse(p.at), value: p.value, band: p.usual ?? undefined }));
  if (data.forecast && rows.length) {
    rows[rows.length - 1].forecast = data.forecast.from.value;
    rows.push({ t: Date.parse(data.forecast.to.at), forecast: data.forecast.to.value });
  }
  const { warnHigh, critHigh, warnLow, critLow } = data.limits;
  const span = rows.length ? rows[rows.length - 1].t - rows[0].t : 0;
  const fmt = (v: number) =>
    new Date(v).toLocaleString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-GB", span > 86_400_000 ? { weekday: "short", hour: "2-digit" } : { hour: "2-digit", minute: "2-digit" });

  if (!rows.length) return <div className="small muted" style={{ height: 220, display: "grid", placeItems: "center" }}>{t("noData")}</div>;
  return (
    <div dir="ltr" style={{ width: "100%", height: 240 }} data-testid="signal-chart">
      <ResponsiveContainer>
        <ComposedChart data={rows} margin={{ top: 10, right: 12, bottom: 0, left: 0 }}>
          <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={fmt} tick={{ fontSize: 11, fill: "#69716B" }} stroke="#D9DCD2" />
          <YAxis width={44} tick={{ fontSize: 11, fill: "#69716B" }} stroke="#D9DCD2" domain={["auto", "auto"]} />
          <Tooltip
            labelFormatter={(v) => fmt(Number(v))}
            formatter={(v: unknown, name) => [
              Array.isArray(v) ? `${Number(v[0]).toFixed(sensor.decimals)}–${Number(v[1]).toFixed(sensor.decimals)}` : `${Number(v).toFixed(sensor.decimals)} ${sensor.unit}`,
              t(String(name) as "value"),
            ]}
          />
          {data.alerts.map((a) => (
            <ReferenceArea key={a.code} x1={Math.max(Date.parse(a.from), rows[0].t)} x2={a.to ? Date.parse(a.to) : rows[rows.length - 1].t} fill="#B9442F" fillOpacity={0.06} />
          ))}
          <Area dataKey="band" name="band" stroke="none" fill="#3E7A57" fillOpacity={0.12} isAnimationActive={false} />
          {warnHigh != null && <ReferenceLine y={warnHigh} stroke="var(--warn)" strokeDasharray="6 4" />}
          {critHigh != null && <ReferenceLine y={critHigh} stroke="var(--crit)" strokeDasharray="2 3" />}
          {warnLow != null && <ReferenceLine y={warnLow} stroke="var(--warn)" strokeDasharray="6 4" />}
          {critLow != null && <ReferenceLine y={critLow} stroke="var(--crit)" strokeDasharray="2 3" />}
          <Line dataKey="value" name="value" stroke="#1D231F" strokeWidth={1.6} dot={false} isAnimationActive={false} connectNulls />
          <Line dataKey="forecast" name="forecast" stroke="var(--ai)" strokeDasharray="6 4" strokeWidth={1.6} dot={false} isAnimationActive={false} connectNulls />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
