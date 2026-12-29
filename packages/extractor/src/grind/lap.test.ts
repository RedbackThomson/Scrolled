// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { computeMobLaps, tourCost } from './lap';
import type { Foothold, MapGeometry } from './walkGraph';

function floor(
  id: number,
  x1: number,
  x2: number,
  y: number,
  extra: Partial<Foothold> = {},
): Foothold {
  return { id, x1, y1: y, x2, y2: y, prev: 0, next: 0, forbidFallDown: false, ...extra };
}

function geometry(over: Partial<MapGeometry> = {}): MapGeometry {
  return { footholds: [], ropes: [], portals: [], swim: false, ...over };
}

describe('tourCost', () => {
  it('is zero for a single stop', () => {
    expect(tourCost([[0]])).toBe(0);
  });

  it('finds the cheap direction of an asymmetric loop', () => {
    // 0→1→2→0 costs 3; the reverse costs 30.
    const d = [
      [0, 1, 10],
      [10, 0, 1],
      [1, 10, 0],
    ];
    expect(tourCost(d)).toBe(3);
  });
});

describe('computeMobLaps', () => {
  it('walks there and back along one floor', () => {
    const geo = geometry({ footholds: [floor(1, 0, 1000, 0)] });
    const spawns = [
      { mobId: 7, x: 0, cy: 0, fh: 1 },
      { mobId: 7, x: 1000, cy: 0, fh: 1 },
    ];
    const [lap] = computeMobLaps(geo, 1, spawns);
    // 1000 px each way at 125 px/s.
    expect(lap!.stops).toBe(2);
    expect(lap!.lapSeconds).toBeCloseTo(16, 5);
    expect(lap!.killsPerMin).toBeCloseTo((60 * 2) / (16 + 2), 5);
  });

  it('counts spawns close together as one stop, capped by the respawn floor', () => {
    const geo = geometry({ footholds: [floor(1, 0, 1000, 0)] });
    const spawns = [100, 200, 300].map((x) => ({ mobId: 7, x, cy: 0, fh: 1 }));
    const [lap] = computeMobLaps(geo, 1, spawns);
    expect(lap!.stops).toBe(1);
    expect(lap!.lapSeconds).toBe(0);
    // 3 kills in max(0 + 3 s, 8 s).
    expect(lap!.killsPerMin).toBeCloseTo((60 * 3) / 8, 5);
  });

  it('reports share inputs per mob', () => {
    const geo = geometry({ footholds: [floor(1, 0, 1000, 0)] });
    const spawns = [
      { mobId: 7, x: 0, cy: 0, fh: 1 },
      { mobId: 8, x: 500, cy: 0, fh: 1 },
      { mobId: 8, x: 900, cy: 0, fh: 1 },
    ];
    const laps = computeMobLaps(geo, 1, spawns);
    expect(laps.map((l) => [l.mobId, l.spawns, l.mapSpawns])).toEqual([
      [7, 1, 3],
      [8, 2, 3],
    ]);
  });

  it('climbs a rope to reach an upper floor', () => {
    const geo = geometry({
      footholds: [floor(1, 0, 400, 0), floor(2, 0, 400, -300)],
      ropes: [{ x: 200, y1: -300, y2: -10 }],
    });
    const spawns = [
      { mobId: 7, x: 200, cy: 0, fh: 1 },
      { mobId: 7, x: 200, cy: -300, fh: 2 },
    ];
    const [lap] = computeMobLaps(geo, 1, spawns);
    // Up the rope (grab + 290 px at 75 px/s), then drop back down.
    expect(lap!.lapSeconds).toBeGreaterThan(4);
    expect(lap!.lapSeconds).toBeLessThan(6);
  });

  it('charges a fixed penalty for a hop the graph cannot make', () => {
    const geo = geometry({ footholds: [floor(1, 0, 1000, 0), floor(2, 600, 1000, -600)] });
    const spawns = [
      { mobId: 7, x: 200, cy: 0, fh: 1 },
      { mobId: 7, x: 800, cy: -600, fh: 2 },
    ];
    const [lap] = computeMobLaps(geo, 1, spawns);
    // The way up is impossible (20 s); falling back down off the open end is possible.
    expect(lap!.lapSeconds).toBeGreaterThan(20);
    expect(lap!.lapSeconds).toBeLessThan(40);
  });

  it('swims in straight lines on swim maps', () => {
    const geo = geometry({ footholds: [floor(1, 0, 1400, 0)], swim: true });
    const spawns = [
      { mobId: 7, x: 0, cy: 0, fh: 1 },
      { mobId: 7, x: 1400, cy: 0, fh: 1 },
    ];
    const [lap] = computeMobLaps(geo, 1, spawns);
    expect(lap!.lapSeconds).toBeCloseTo(20, 5);
  });
});
