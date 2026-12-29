import { describe, expect, it } from 'vitest';
import { PAD_L, PAD_R, makeAxis, nearestDot, packBeeswarm } from './beeswarmLayout';

const linear = (v: number) => v;

function overlaps(dots: { x: number; y: number; r: number }[]) {
  for (let i = 0; i < dots.length; i++) {
    for (let j = i + 1; j < dots.length; j++) {
      const a = dots[i]!;
      const b = dots[j]!;
      if (Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r - 1e-6) return true;
    }
  }
  return false;
}

describe('packBeeswarm', () => {
  const spread = Array.from({ length: 80 }, (_, i) => ({ id: i, value: 100 + (i % 17) * 3 }));

  it('places dots without overlaps', () => {
    expect(overlaps(packBeeswarm(spread, linear, 4, 32))).toBe(false);
  });

  it('keeps every dot at its value when there is room', () => {
    const sparse = [0, 20, 40].map((v, i) => ({ id: i, value: v }));
    expect(packBeeswarm(sparse, linear, 4, 32).map((p) => [p.x, p.y])).toEqual([
      [0, 0],
      [20, 0],
      [40, 0],
    ]);
  });

  it('spreads ties into a hump instead of a tower past the height cap', () => {
    const ties = Array.from({ length: 30 }, (_, i) => ({ id: i, value: 100 }));
    const packed = packBeeswarm(ties, linear, 4, 20);
    expect(overlaps(packed)).toBe(false);
    expect(new Set(packed.map((p) => p.x)).size).toBeGreaterThan(1);
    expect(Math.max(...packed.map((p) => Math.abs(p.y)))).toBeLessThan(30 * 8);
  });

  it('puts the focus dot first, on the centre line, at its own radius', () => {
    const focus = packBeeswarm(spread, linear, 4, 32, { id: 40, r: 8 }).find(
      (p) => p.item.id === 40,
    )!;
    expect(focus).toMatchObject({ x: spread[40]!.value, y: 0, r: 8 });
  });

  it('is deterministic', () => {
    expect(packBeeswarm(spread, linear, 4, 32)).toEqual(packBeeswarm(spread, linear, 4, 32));
  });
});

describe('makeAxis', () => {
  it('maps the value range inside the gutters', () => {
    const { x } = makeAxis([10, 20], 400, { log: false });
    expect(x(10)).toBeGreaterThan(PAD_L);
    expect(x(20)).toBeLessThan(400 - PAD_R);
    expect(x(15)).toBeCloseTo((x(10) + x(20)) / 2);
  });

  it('clamps off-scale values to the edges', () => {
    const { x } = makeAxis([10, 20], 400, { log: false });
    expect(x(-1000)).toBe(PAD_L);
    expect(x(1000)).toBe(400 - PAD_R);
  });

  it('spaces log ticks evenly by ratio and keeps them apart', () => {
    const { x, ticks } = makeAxis([0.01, 0.2], 640, { log: true, tickSteps: [1, 2, 5] });
    expect(ticks).toContain(0.1);
    expect(x(0.02) - x(0.01)).toBeCloseTo(x(0.2) - x(0.1));
    for (let i = 1; i < ticks.length; i++) {
      expect(x(ticks[i]!) - x(ticks[i - 1]!)).toBeGreaterThan(44);
    }
  });

  it('handles a single value', () => {
    const { x } = makeAxis([5], 300, { log: true });
    expect(Number.isFinite(x(5))).toBe(true);
  });
});

describe('nearestDot', () => {
  const dots = [
    { id: 'a', x: 0, y: 0, r: 4 },
    { id: 'b', x: 20, y: 0, r: 4 },
  ];

  it('picks the closest dot within reach', () => {
    expect(nearestDot(dots, 14, 0, 10)?.id).toBe('b');
  });

  it('ignores dots out of reach', () => {
    expect(nearestDot(dots, 60, 0, 10)).toBeUndefined();
  });
});
