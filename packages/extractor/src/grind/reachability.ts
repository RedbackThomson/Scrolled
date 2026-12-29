import { WalkGraph, type MapGeometry } from './walkGraph';

export interface ReachPortal {
  name: string;
  targetMapId: number | null;
  targetPortal: string | null;
  portalType: number | null;
  script: string | null;
}

export interface ReachMap {
  id: number;
  town: boolean;
  portals: ReachPortal[];
  /** Portal names reachable on foot from each portal; null when the map has no walkable floor to check. */
  onFoot: Map<string, Set<string>> | null;
}

const NO_TARGET = 999999999;

// Maps below this id are the one-way starter island: nothing leads back.
const FIRST_WORLD_MAP = 100000000;

// The 90–99xxxxxxx blocks hold event, party-quest and other instance maps.
// They are never reachable by walking, even when an ordinary portal leads in.
const INSTANCE_BLOCK = /^9\d/;

// NPC warps live in server scripts, not the game files, so the two that open
// whole farming areas with no inbound portal are listed by hand: a ride
// boarded from a theme-park map, and a hideout entered from a town.
const NPC_WARPS = new Map<number, number[]>([
  [551030000, Array.from({ length: 20 }, (_, i) => 551030001 + i)],
  [801000000, [801040000]],
]);

export function isInstanceMap(id: number): boolean {
  return INSTANCE_BLOCK.test(String(id).padStart(9, '0'));
}

/** Which portal names a player can walk to from each portal on this map. */
export function portalsOnFoot(
  geometry: MapGeometry,
  mapId: number,
): Map<string, Set<string>> | null {
  if (geometry.footholds.length === 0 || geometry.portals.length === 0 || geometry.swim) {
    return null;
  }
  const g = new WalkGraph(geometry, mapId);
  if (g.runs.length === 0) return null;
  const nodes = new Map<string, number>();
  for (const p of geometry.portals) {
    const n = g.portalNode(p);
    if (n !== null && !nodes.has(p.name)) nodes.set(p.name, n);
  }
  if (nodes.size === 0) return null;
  g.finish();
  const out = new Map<string, Set<string>>();
  for (const [name, node] of nodes) {
    const dist = g.shortest(node);
    out.set(name, new Set([...nodes].filter(([, n]) => Number.isFinite(dist[n])).map(([b]) => b)));
  }
  return out;
}

/**
 * Maps a player can walk into from a town. Script portals and target-less
 * portals are resolved by the server, but the far side's exit portal usually
 * names them, so the edge is inferred from that exit.
 */
export function reachableMaps(maps: ReachMap[]): Set<number> {
  const byId = new Map(maps.map((m) => [m.id, m]));
  const scriptPortals = new Set<string>();
  for (const m of maps) {
    for (const p of m.portals) {
      const scripted = !!p.script || p.targetMapId === null || p.targetMapId === NO_TARGET;
      if (p.portalType !== null && p.portalType !== 0 && scripted)
        scriptPortals.add(`${m.id}:${p.name}`);
    }
  }
  // (map, portal name) -> [destination map, entry portal there]
  const scriptEdges = new Map<number, [string, number, string][]>();
  for (const m of maps) {
    for (const p of m.portals) {
      if (p.targetMapId === null || p.targetMapId === m.id) continue;
      if (!scriptPortals.has(`${p.targetMapId}:${p.targetPortal ?? ''}`)) continue;
      const list = scriptEdges.get(p.targetMapId) ?? [];
      list.push([p.targetPortal ?? '', m.id, p.name]);
      scriptEdges.set(p.targetMapId, list);
    }
  }

  const towns = maps.filter((m) => m.town && m.id >= FIRST_WORLD_MAP && !isInstanceMap(m.id));
  const reached = new Set(towns.map((m) => m.id));
  const seen = new Set<string>();
  let frontier: [number, string | null][] = towns.map((m) => [m.id, null]);
  while (frontier.length > 0) {
    const next: [number, string | null][] = [];
    for (const [id, entry] of frontier) {
      const key = `${id}:${entry ?? ''}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const map = byId.get(id);
      const usable = entry !== null ? (map?.onFoot?.get(entry) ?? null) : null;
      const canUse = (name: string) => usable === null || usable.has(name);
      const targets: [number, string | null][] = [];
      for (const p of map?.portals ?? []) {
        const tm = p.targetMapId;
        if (tm === null || tm === NO_TARGET || tm === id || !canUse(p.name)) continue;
        targets.push([tm, p.targetPortal || null]);
      }
      for (const [name, dst, entryName] of scriptEdges.get(id) ?? []) {
        if (canUse(name)) targets.push([dst, entryName]);
      }
      for (const w of NPC_WARPS.get(id) ?? []) targets.push([w, null]);
      for (const [tm, tn] of targets) {
        if (isInstanceMap(tm)) continue;
        reached.add(tm);
        next.push([tm, tn]);
      }
    }
    frontier = next;
  }
  return reached;
}
