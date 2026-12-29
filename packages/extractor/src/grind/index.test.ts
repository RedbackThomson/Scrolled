// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { WzNodeTree } from '../parser';
import { GrindCollector } from './index';

function node(name: string, children: WzNodeTree[] = [], scalar?: string | number): WzNodeTree {
  return {
    name,
    fullPath: name,
    kind: 'property',
    hasChildren: children.length > 0,
    scalar,
    children,
  };
}

const scalars = (name: string, values: Record<string, string | number>) =>
  node(
    name,
    Object.entries(values).map(([k, v]) => node(k, [], v)),
  );

function floorMap(): WzNodeTree {
  return node('geometry', [
    node('foothold', [
      node('0', [node('1', [scalars('1', { x1: 0, y1: 0, x2: 1000, y2: 0, prev: 0, next: 0 })])]),
    ]),
  ]);
}

function life(entries: Record<string, string | number>[]): WzNodeTree {
  return node(
    'life',
    entries.map((e, i) => scalars(String(i), e)),
  );
}

describe('GrindCollector', () => {
  it('turns map trees into grind rows with reachability', () => {
    const c = new GrindCollector();
    c.add({
      id: 100000000,
      info: scalars('info', { town: 1 }),
      life: undefined,
      portals: [
        {
          name: 'east',
          targetMapId: 100010000,
          targetPortal: 'west',
          portalType: 2,
          script: null,
          x: 900,
          y: -10,
        },
      ],
      geometry: floorMap(),
    });
    for (const id of [100010000, 100020000]) {
      c.add({
        id,
        info: scalars('info', {}),
        life: life([
          { type: 'm', id: '0100100', x: 100, y: -5, cy: 0, fh: 1 },
          { type: 'm', id: '0100100', x: 900, y: -5, cy: 0, fh: 1 },
          { type: 'm', id: '0100101', x: 500, y: -5, cy: 0, fh: 1, hide: 1 },
          { type: 'n', id: '1000', x: 0, y: 0 },
        ]),
        portals: [
          {
            name: 'west',
            targetMapId: 100000000,
            targetPortal: 'east',
            portalType: 2,
            script: null,
            x: 100,
            y: -10,
          },
        ],
        geometry: floorMap(),
      });
    }
    const rows = c.finish();
    expect(rows.map((r) => [r.mapId, r.mobId, r.spawns, r.mapSpawns, r.reachable])).toEqual([
      [100010000, 100100, 2, 2, true],
      [100020000, 100100, 2, 2, false],
    ]);
    expect(rows[0]!.killsPerMin).toBeGreaterThan(0);
  });

  it('only reads geometry for maps with visible spawns or portals', () => {
    expect(GrindCollector.wants(undefined, 0)).toBe(false);
    expect(GrindCollector.wants(life([{ type: 'm', id: 1, hide: 1 }]), 0)).toBe(false);
    expect(GrindCollector.wants(life([{ type: 'm', id: 1 }]), 0)).toBe(true);
    expect(GrindCollector.wants(undefined, 1)).toBe(true);
  });
});
