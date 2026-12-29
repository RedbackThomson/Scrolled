import type { MapMobGrindRecord } from '@scrolled/game-db/db';
import type { WzNodeTree } from '../parser';
import { childToNumber, childToString } from '../extractors/wzCoerce';
import { computeMobLaps, type MobLap, type SpawnPoint } from './lap';
import { portalsOnFoot, reachableMaps, type ReachMap, type ReachPortal } from './reachability';
import type { Foothold, GraphPortal, MapGeometry, Rope } from './walkGraph';

export { computeMobLaps, killsPerMinute, tourCost } from './lap';
export { CardFamilies, cardKills } from './cardFamilies';
export { reachableMaps, portalsOnFoot, isInstanceMap } from './reachability';
export { WalkGraph } from './walkGraph';
export type { MapGeometry } from './walkGraph';

/** The parts of a map image the grind inputs need, beyond what map extraction already reads. */
export const GRIND_GEOMETRY_SUBTREES = ['foothold', 'ladderRope'];
/** `image -> foothold -> layer -> group -> id -> scalar`. */
export const GRIND_GEOMETRY_DEPTH = 5;

function readFootholds(tree: WzNodeTree | undefined): Foothold[] {
  const out: Foothold[] = [];
  for (const layer of tree?.children ?? []) {
    for (const group of layer.children) {
      for (const fh of group.children) {
        const id = Number(fh.name);
        const x1 = childToNumber(fh, 'x1');
        const y1 = childToNumber(fh, 'y1');
        const x2 = childToNumber(fh, 'x2');
        const y2 = childToNumber(fh, 'y2');
        if (!Number.isFinite(id) || x1 === null || y1 === null || x2 === null || y2 === null) {
          continue;
        }
        out.push({
          id,
          x1,
          y1,
          x2,
          y2,
          prev: childToNumber(fh, 'prev') ?? 0,
          next: childToNumber(fh, 'next') ?? 0,
          forbidFallDown: childToNumber(fh, 'forbidFallDown') === 1,
        });
      }
    }
  }
  return out;
}

function readRopes(tree: WzNodeTree | undefined): Rope[] {
  const out: Rope[] = [];
  for (const r of tree?.children ?? []) {
    const x = childToNumber(r, 'x');
    const y1 = childToNumber(r, 'y1');
    const y2 = childToNumber(r, 'y2');
    if (x !== null && y1 !== null && y2 !== null) out.push({ x, y1, y2 });
  }
  return out;
}

export interface GrindMapInput {
  id: number;
  info: WzNodeTree | undefined;
  life: WzNodeTree | undefined;
  portals: (ReachPortal & { x: number | null; y: number | null })[];
  /** The `foothold` / `ladderRope` subtrees, when the map has any. */
  geometry: WzNodeTree | null;
  /** The carded mobs a spawned mob's kill counts toward; defaults to the mob itself. */
  killsFor?: (mobId: number) => number[];
}

/**
 * Collects per-map travel data during map extraction, then resolves
 * reachability once every map's portals are known.
 */
export class GrindCollector {
  private readonly laps: { mapId: number; lap: MobLap }[] = [];
  private readonly reach: ReachMap[] = [];

  /** Whether this map needs its geometry read at all. */
  static wants(life: WzNodeTree | undefined, portalCount: number): boolean {
    return portalCount > 0 || visibleSpawns(life).length > 0;
  }

  add(input: GrindMapInput): void {
    const geometryById = new Map((input.geometry?.children ?? []).map((c) => [c.name, c]));
    const graphPortals: GraphPortal[] = input.portals.map((p) => ({
      name: p.name,
      targetMapId: p.targetMapId,
      targetPortal: p.targetPortal,
      x: p.x ?? 0,
      y: p.y ?? 0,
    }));
    const geometry: MapGeometry = {
      footholds: readFootholds(geometryById.get('foothold')),
      ropes: readRopes(geometryById.get('ladderRope')),
      portals: graphPortals,
      swim: childToNumber(input.info, 'swim') === 1,
    };
    const spawns = visibleSpawns(input.life, input.killsFor);
    if (spawns.length > 0 && geometry.footholds.length > 0) {
      for (const lap of computeMobLaps(geometry, input.id, spawns)) {
        this.laps.push({ mapId: input.id, lap });
      }
    }
    this.reach.push({
      id: input.id,
      town: childToNumber(input.info, 'town') === 1,
      portals: input.portals,
      onFoot: portalsOnFoot(geometry, input.id),
    });
  }

  finish(): MapMobGrindRecord[] {
    const reachable = reachableMaps(this.reach);
    return this.laps.map(({ mapId, lap }) => ({
      mapId,
      mobId: lap.mobId,
      spawns: lap.spawns,
      mapSpawns: lap.mapSpawns,
      stops: lap.stops,
      lapSeconds: lap.lapSeconds,
      killsPerMin: lap.killsPerMin,
      respawnSeconds: lap.respawnSeconds,
      reachable: reachable.has(mapId),
    }));
  }
}

/** Ids of the mobs a map visibly spawns, before card families are applied. */
export function spawnedMobIds(life: WzNodeTree | undefined): number[] {
  return [...new Set(visibleSpawns(life).map((s) => s.mobId))];
}

/**
 * Mob spawn points a player can see; hidden ones are scripted or event spawns.
 * A spawn whose kill counts toward several carded mobs appears once for each.
 */
function visibleSpawns(
  life: WzNodeTree | undefined,
  killsFor: (mobId: number) => number[] = (id) => [id],
): SpawnPoint[] {
  const out: SpawnPoint[] = [];
  for (const entry of life?.children ?? []) {
    if (childToString(entry, 'type') !== 'm' || childToNumber(entry, 'hide') === 1) continue;
    const mobId = childToNumber(entry, 'id');
    if (mobId === null) continue;
    const point = {
      x: childToNumber(entry, 'x') ?? 0,
      cy: childToNumber(entry, 'cy') ?? childToNumber(entry, 'y') ?? 0,
      fh: childToNumber(entry, 'fh') ?? 0,
      mobTime: childToNumber(entry, 'mobTime') ?? 0,
    };
    for (const kill of killsFor(mobId)) out.push({ mobId: kill, ...point });
  }
  return out;
}
