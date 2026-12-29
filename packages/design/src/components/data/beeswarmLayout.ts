/** Left gutter for row labels, right gutter so edge dots aren't clipped. */
export const PAD_L = 84;
export const PAD_R = 14;
const GAP = 0.8;
const MIN_TICK_SPACING = 44;

export interface BeeswarmAxis {
  x: (value: number) => number;
  ticks: number[];
}

/**
 * Fit an axis to `values`. Values outside the fitted range are clamped to the
 * edges, so a caller can leave outliers out of `values` and still draw them.
 */
export function makeAxis(
  values: number[],
  width: number,
  { log, tickSteps = [1, 2, 5] }: { log: boolean; tickSteps?: number[] },
): BeeswarmAxis {
  const t = (v: number) => (log ? Math.log10(v) : v);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pad = log ? 0 : (max - min) * 0.05 || 1;
  const lo = log ? Math.log10(min * 0.9) : min - pad;
  const hi = log ? Math.log10(max * 1.1) : max + pad;
  const span = hi - lo || 1;
  const x = (v: number) =>
    PAD_L + ((Math.min(hi, Math.max(lo, t(v))) - lo) / span) * (width - PAD_L - PAD_R);
  const candidates = log
    ? Array.from(
        { length: Math.ceil(hi) - Math.floor(lo) + 1 },
        (_, i) => 10 ** (Math.floor(lo) + i),
      ).flatMap((decade) => tickSteps.map((step) => +(decade * step).toPrecision(3)))
    : Array.from({ length: 6 }, (_, i) => +(lo + (span * i) / 5).toPrecision(3));
  const ticks: number[] = [];
  for (const c of candidates.filter((c) => t(c) > lo && t(c) < hi)) {
    if (!ticks.length || x(c) - x(ticks[ticks.length - 1]!) > MIN_TICK_SPACING) ticks.push(c);
  }
  return { x, ticks };
}

export interface PackedDot<T> {
  item: T;
  x: number;
  /** Offset from the row's centre line. */
  y: number;
  r: number;
}

/**
 * Accurate beeswarm packing: each dot takes the smallest vertical offset where
 * it doesn't overlap the dots already placed. Past `maxHalf` a dot slides up to
 * five radii sideways instead, so many equal values form a hump rather than a
 * single-file tower. Deterministic, so the picture never jitters between renders.
 */
export function packBeeswarm<T extends { id: string | number; value: number }>(
  items: T[],
  xOf: (value: number) => number,
  r: number,
  maxHalf: number,
  focus?: { id: T['id']; r: number },
): PackedDot<T>[] {
  const placed: PackedDot<T>[] = [];
  const order = [...items].sort((a, b) =>
    a.id === focus?.id ? -1 : b.id === focus?.id ? 1 : a.value - b.value,
  );
  const fit = (x: number, rr: number) => {
    const near = placed.filter((p) => Math.abs(p.x - x) < p.r + rr + GAP);
    const candidates = [0];
    for (const p of near) {
      const d = p.r + rr + GAP;
      const dy = Math.sqrt(Math.max(0, d * d - (p.x - x) ** 2));
      candidates.push(p.y + dy, p.y - dy);
    }
    candidates.sort((a, b) => Math.abs(a) - Math.abs(b));
    return (
      candidates.find((cy) =>
        near.every((p) => Math.hypot(p.x - x, p.y - cy) >= p.r + rr + GAP - 1e-6),
      ) ?? 0
    );
  };
  for (const item of order) {
    const x0 = xOf(item.value);
    const rr = item.id === focus?.id ? focus.r : r;
    let best = { x: x0, y: fit(x0, rr) };
    for (let dx = 1; Math.abs(best.y) + rr > maxHalf && dx <= rr * 5; dx++) {
      for (const x of [x0 - dx, x0 + dx]) {
        const y = fit(x, rr);
        if (Math.abs(y) < Math.abs(best.y)) best = { x, y };
      }
    }
    placed.push({ item, x: best.x, y: best.y, r: rr });
  }
  return placed;
}

/** The dot nearest (px, py) whose edge is within `reach`, or undefined. */
export function nearestDot<D extends { x: number; y: number; r: number }>(
  dots: D[],
  px: number,
  py: number,
  reach: number,
): D | undefined {
  let best: D | undefined;
  let bestD = Infinity;
  for (const d of dots) {
    const dist = Math.hypot(d.x - px, d.y - py) - d.r;
    if (dist < bestD) {
      bestD = dist;
      best = d;
    }
  }
  return bestD <= reach ? best : undefined;
}
