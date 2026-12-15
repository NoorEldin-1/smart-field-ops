/* Isometric SVG engine, ported 1:1 from design/design-reference.html. Pure functions returning SVG strings. */
export const S = 14;
const C = Math.cos(Math.PI / 6);
const Sn = 0.5;
type Pt = [number, number];

export function P(ox: number, oy: number, x: number, y: number, z: number, s = S): Pt {
  return [ox + (x - y) * C * s, oy + (x + y) * Sn * s - z * s];
}

export function poly(pts: Pt[], fill: string, stroke = "rgba(29,35,31,.18)"): string {
  return `<polygon points="${pts.map((p) => p.join(",")).join(" ")}" fill="${fill}" stroke="${stroke}" stroke-width=".7" stroke-linejoin="round"/>`;
}

export interface BoxStyle {
  top?: string;
  right?: string;
  left?: string;
  floors?: number;
  win?: number;
}

export function box(o: Pt, x: number, y: number, z: number, w: number, d: number, h: number, c: BoxStyle = {}, s = S): string {
  const t = c.top || "#F5F4EF";
  const r = c.right || "#DADBD2";
  const l = c.left || "#C6C9BE";
  const p = (a: number, b: number, cc: number) => P(o[0], o[1], a, b, cc, s);
  let g =
    poly([p(x, y + d, z), p(x + w, y + d, z), p(x + w, y + d, z + h), p(x, y + d, z + h)], l) +
    poly([p(x + w, y, z), p(x + w, y + d, z), p(x + w, y + d, z + h), p(x + w, y, z + h)], r) +
    poly([p(x, y, z + h), p(x + w, y, z + h), p(x + w, y + d, z + h), p(x, y + d, z + h)], t);
  if (c.floors) {
    for (let k = c.floors; k < h; k += c.floors) {
      g += `<polyline points="${[p(x, y + d, z + k), p(x + w, y + d, z + k), p(x + w, y, z + k)].map((q) => q.join(",")).join(" ")}" fill="none" stroke="rgba(29,35,31,.14)" stroke-width=".8"/>`;
    }
  }
  if (c.win) {
    for (let k = 1; k < h - 0.5; k += c.win) {
      for (let j = 0.6; j < w - 0.4; j += 1.2) {
        const a = p(x + j, y + d, z + k);
        const b = p(x + j + 0.7, y + d, z + k + 0.6);
        g += `<rect x="${a[0]}" y="${b[1]}" width="${b[0] - a[0]}" height="${a[1] - b[1]}" fill="rgba(70,90,100,.25)"/>`;
      }
    }
  }
  return g;
}

export function cyl(o: Pt, x: number, y: number, z: number, r: number, h: number, col = "#E9EAE3", s = S): string {
  const [cx, cy] = P(o[0], o[1], x, y, z, s);
  const rx = r * s * 1.2;
  const ry = r * s * 0.6;
  const hh = h * s;
  return `<path d="M${cx - rx} ${cy} v${-hh} a${rx} ${ry} 0 0 0 ${2 * rx} 0 v${hh} a${rx} ${ry} 0 0 1 ${-2 * rx} 0z" fill="#CFD2C8" stroke="rgba(29,35,31,.18)"/><ellipse cx="${cx}" cy="${cy - hh}" rx="${rx}" ry="${ry}" fill="${col}" stroke="rgba(29,35,31,.18)"/>`;
}

export function tree(o: Pt, x: number, y: number, s = S): string {
  const [cx, cy] = P(o[0], o[1], x, y, 0, s);
  return `<ellipse cx="${cx}" cy="${cy}" rx="${0.5 * s}" ry="${0.25 * s}" fill="rgba(29,35,31,.15)"/><circle cx="${cx}" cy="${cy - s * 0.9}" r="${s * 0.55}" fill="#7F9670"/><circle cx="${cx - 3}" cy="${cy - s * 1.05}" r="${s * 0.25}" fill="#95AA85"/>`;
}

/** Origin of the command-center hero scene (viewBox 0 0 1200 640). */
export const HERO_ORIGIN: Pt = [700, 150];

export function heroParts(): string[] {
  const o = HERO_ORIGIN;
  const g: string[] = [];
  g.push(box(o, 0, 0, -1.6, 34, 24, 1.6, { top: "#B8C3A9", right: "#8C7B62", left: "#7A6A53" }));
  g.push(box(o, 1, 1, 0, 32, 22, 0.05, { top: "#A9B798" }));
  g.push(box(o, 1, 11, 0, 32, 1.6, 0.08, { top: "#D8D9D1" }));
  g.push(box(o, 15, 1, 0, 1.6, 22, 0.09, { top: "#D8D9D1" }));
  g.push(box(o, 3, 3, 0, 7, 6, 10, { floors: 1.25, win: 1.25, right: "#E2E3DB", left: "#CDD0C6" }));
  g.push(box(o, 4, 4, 10, 5, 4, 1.2, {}));
  g.push(box(o, 18, 2, 0, 12, 7, 4.5, { floors: 0 }));
  [[19, 3], [21.6, 3], [24.2, 3], [26.8, 3]].forEach(([a, b], i) =>
    g.push(box(o, a, b, 4.5, 2, 4, 1.6, { top: i === 0 ? "#F0C9BE" : "#F2F2EC", right: i === 0 ? "#D99C8C" : "#D9DAD1" })),
  );
  g.push(box(o, 3, 14, 0, 8, 6, 3.5, {}));
  g.push(cyl(o, 13, 16, 0, 1.4, 4));
  g.push(cyl(o, 13, 19.5, 0, 1.4, 4));
  [[18, 14], [22, 14], [26, 14], [18, 18], [22, 18], [26, 18]].forEach(([a, b]) =>
    g.push(box(o, a, b, 0, 3, 3, 2.6, { top: "#F3EFE6", right: "#E3DCCD", left: "#D2CAB9" })),
  );
  g.push(box(o, 31, 14, 0, 1.6, 7, 2.2, {}));
  [[1.5, 10], [12.5, 2], [13, 10], [31, 2], [32, 9], [2, 21.5], [9, 21.8], [16.8, 21.6], [30, 22]].forEach(([a, b]) => g.push(tree(o, a, b)));
  return g;
}

/** Where each site sits in the hero scene (scene units). */
export const SITE_SPOTS: Record<string, { x: number; y: number; z: number }> = {
  RHT: { x: 6, y: 6, z: 11.4 },
  KDC: { x: 22, y: 4, z: 6.2 },
  RHQ: { x: 7, y: 17, z: 3.6 },
  DRC: { x: 24, y: 20, z: 2.6 },
  DAT: { x: 32, y: 17, z: 2.4 },
};

export type MiniKind = "tower" | "dc" | "res" | "hq" | "tw";
export const SITE_KIND: Record<string, MiniKind> = { RHT: "tower", KDC: "dc", DRC: "res", RHQ: "hq", DAT: "tw" };

export function miniSite(kind: MiniKind, viewBox = "0 0 400 200"): string {
  const o: Pt = [200, 40];
  const g = [box(o, 0, 0, -0.8, 14, 11, 0.8, { top: "#B8C3A9", right: "#8C7B62", left: "#7A6A53" }, 10)];
  if (kind === "tower") g.push(box(o, 4, 3, 0, 5, 5, 11, { floors: 1.2, win: 1.2 }, 10));
  if (kind === "dc") {
    g.push(box(o, 2, 2, 0, 10, 6, 3.5, {}, 10));
    [[3, 3], [5.5, 3], [8, 3]].forEach(([a, b]) => g.push(box(o, a, b, 3.5, 2, 3, 1.3, {}, 10)));
  }
  if (kind === "res") {
    [[1, 1], [5, 1], [9, 1], [1, 6], [5, 6], [9, 6]].forEach(([a, b]) =>
      g.push(box(o, a, b, 0, 3, 3, 2.4, { top: "#F3EFE6", right: "#E3DCCD", left: "#D2CAB9" }, 10)),
    );
  }
  if (kind === "hq") {
    g.push(box(o, 2, 2, 0, 8, 7, 6, { floors: 1.5, win: 1.5 }, 10));
    g.push(cyl(o, 12, 8, 0, 1, 3, "#E9EAE3", 10));
  }
  if (kind === "tw") {
    g.push(box(o, 3, 2, 0, 6, 6, 8, { floors: 1.6, win: 1.6 }, 10));
    g.push(box(o, 1, 8, 0, 4, 2, 2, {}, 10));
  }
  return `<svg viewBox="${viewBox}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${g.join("")}</svg>`;
}

/** Deterministic sparkline path (same generator as the reference). */
export function sparkPath(seed: number, n = 40): { d: string; last: Pt } {
  let s = seed;
  const r = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  const pts: Pt[] = [];
  let v = 0.5;
  for (let i = 0; i < n; i++) {
    v += (r() - 0.5) * 0.25;
    v = Math.max(0.1, Math.min(0.9, v));
    pts.push([i * (240 / (n - 1)), 50 - v * 44]);
  }
  return { d: pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(""), last: pts[n - 1] };
}
