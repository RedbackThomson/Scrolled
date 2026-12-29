// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  isInstanceMap,
  portalsOnFoot,
  reachableMaps,
  type ReachMap,
  type ReachPortal,
} from './reachability';
import type { Foothold } from './walkGraph';

function portal(
  name: string,
  targetMapId: number | null,
  extra: Partial<ReachPortal> = {},
): ReachPortal {
  return { name, targetMapId, targetPortal: null, portalType: 2, script: null, ...extra };
}

function map(id: number, portals: ReachPortal[], extra: Partial<ReachMap> = {}): ReachMap {
  return { id, town: false, portals, onFoot: null, ...extra };
}

describe('isInstanceMap', () => {
  it('flags every 90–99 block and nothing else', () => {
    expect(isInstanceMap(922200000)).toBe(true);
    expect(isInstanceMap(990000000)).toBe(true);
    expect(isInstanceMap(940000000)).toBe(true);
    expect(isInstanceMap(899999999)).toBe(false);
    expect(isInstanceMap(100000000)).toBe(false);
  });
});

describe('reachableMaps', () => {
  it('follows portals out from towns', () => {
    const r = reachableMaps([
      map(100000000, [portal('out', 100010000)], { town: true }),
      map(100010000, [portal('next', 100020000)]),
      map(100020000, []),
      map(100030000, []),
    ]);
    expect([...r].sort()).toEqual([100000000, 100010000, 100020000]);
  });

  it('never seeds from the starter island', () => {
    const r = reachableMaps([map(10000, [portal('out', 20000)], { town: true }), map(20000, [])]);
    expect(r.size).toBe(0);
  });

  it('does not walk into instance maps, even through an ordinary portal', () => {
    const r = reachableMaps([
      map(100000000, [portal('in', 922200000)], { town: true }),
      map(922200000, [portal('deeper', 100050000)]),
      map(100050000, []),
    ]);
    expect(r.has(922200000)).toBe(false);
    expect(r.has(100050000)).toBe(false);
  });

  it('infers a script portal from the exit that names it', () => {
    const r = reachableMaps([
      map(100000000, [portal('subway', null, { script: 'enter_subway', portalType: 6 })], {
        town: true,
      }),
      map(103000100, [portal('back', 100000000, { targetPortal: 'subway' })]),
    ]);
    expect(r.has(103000100)).toBe(true);
  });

  it('only uses portals a player can walk to from where they arrived', () => {
    const r = reachableMaps([
      map(100000000, [portal('in', 200000000, { targetPortal: 'bottom' })], { town: true }),
      map(200000000, [portal('bottom', 100000000), portal('top', 300000000)], {
        onFoot: new Map([
          ['bottom', new Set(['bottom'])],
          ['top', new Set(['top', 'bottom'])],
        ]),
      }),
      map(300000000, []),
    ]);
    expect(r.has(200000000)).toBe(true);
    expect(r.has(300000000)).toBe(false);
  });
});

describe('portalsOnFoot', () => {
  const fh = (id: number, x1: number, x2: number, y: number): Foothold => ({
    id,
    x1,
    y1: y,
    x2,
    y2: y,
    prev: 0,
    next: 0,
    forbidFallDown: false,
  });

  it('lets a player drop down but not climb up without a rope', () => {
    const onFoot = portalsOnFoot(
      {
        footholds: [fh(1, 0, 1500, 0), fh(2, 1000, 1500, -800)],
        ropes: [],
        portals: [
          { name: 'low', targetMapId: 1, targetPortal: null, x: 100, y: -10 },
          { name: 'high', targetMapId: 2, targetPortal: null, x: 1200, y: -810 },
        ],
        swim: false,
      },
      5,
    )!;
    expect([...onFoot.get('low')!]).toEqual(['low']);
    expect([...onFoot.get('high')!].sort()).toEqual(['high', 'low']);
  });

  it('skips maps with no floor', () => {
    expect(portalsOnFoot({ footholds: [], ropes: [], portals: [], swim: false }, 5)).toBeNull();
  });
});
