import { WalkGraph, type MapGeometry } from './walkGraph';

export interface SpawnPoint {
  /** The carded mob this spawn's kill counts toward (see `cardKills`). */
  mobId: number;
  x: number;
  /** Foothold-snapped y (`cy`), falling back to `y`. */
  cy: number;
  fh: number;
  /**
   * Seconds the point waits after its mob dies before refilling; 0 for the
   * usual quick refill, negative for a point that spawns once and never refills.
   */
  mobTime: number;
}

export interface MobLap {
  mobId: number;
  /** This mob's spawn points on the map. */
  spawns: number;
  /** Every spawn point on the map, any mob. */
  mapSpawns: number;
  /** Clusters of spawns close enough to clear from one spot. */
  stops: number;
  lapSeconds: number;
  killsPerMin: number;
  /**
   * The shortest `mobTime` among this mob's refilling spawn points; 0 means as
   * fast as the map allows, -1 that none of them refill.
   */
  respawnSeconds: number;
}

export const LAP_TUNING = {
  /** Seconds to kill one mob. */
  killSeconds: 1,
  /** A cleared spawn point can't refill faster than this, so a lap never counts as shorter. */
  respawnSeconds: 8,
  /** Attack reach in px; spawns on one floor within twice this share a stop. */
  reach: 150,
  /** Seconds charged for a hop the walk graph can't make. */
  unreachableHopSeconds: 20,
  /** Physics.img swimSpeed; swim maps move freely in 2D. */
  swimSpeed: 140,
  /** Seconds to change channel, for farming long-timer spawns by hopping between channels. */
  channelChangeSeconds: 8,
};

/**
 * Each spawn point refills after the lap, the respawn floor or its own timer,
 * whichever is longest. Long timers are farmed by changing channel instead,
 * so the better of the two strategies wins. A point that never refills adds
 * nothing to a sustained rate.
 */
export function killsPerMinute(cycleSeconds: number, allMobTimes: number[]): number {
  const mobTimes = allMobTimes.filter((t) => t >= 0);
  const oneChannel = mobTimes.reduce(
    (sum, t) => sum + 60 / Math.max(cycleSeconds, LAP_TUNING.respawnSeconds, t),
    0,
  );
  const channelHop = (60 * mobTimes.length) / (cycleSeconds + LAP_TUNING.channelChangeSeconds);
  return Math.max(oneChannel, channelHop);
}

/**
 * One closed lap over each mob's spawn points, and the kills per minute it
 * allows. Mobs are assumed to stand at their spawn point.
 */
export function computeMobLaps(
  geometry: MapGeometry,
  mapId: number,
  spawns: SpawnPoint[],
): MobLap[] {
  if (spawns.length === 0) return [];
  const g = new WalkGraph(geometry, mapId);
  const placed = spawns.map((s) => ({ mobId: s.mobId, node: g.spawnNode(s.x, s.cy, s.fh) }));
  g.finish();

  const mobIds = [...new Set(spawns.map((s) => s.mobId))];
  const out: MobLap[] = [];
  for (const mobId of mobIds) {
    const nodes = placed.filter((p) => p.mobId === mobId && p.node !== null).map((p) => p.node!);
    if (nodes.length === 0) continue;
    const stops = clusterStops(g, nodes);
    const dist = g.swim
      ? stops.map((a) =>
          stops.map(
            (b) =>
              Math.hypot(g.nodes[a]!.x - g.nodes[b]!.x, g.nodes[a]!.y - g.nodes[b]!.y) /
              LAP_TUNING.swimSpeed,
          ),
        )
      : stops.map((a) => {
          const row = g.shortest(a);
          return stops.map((b) => row[b]!);
        });
    const capped = dist.map((r) =>
      r.map((d) => (Number.isFinite(d) ? d : LAP_TUNING.unreachableHopSeconds)),
    );
    const lap = tourCost(capped);
    const mobTimes = spawns.filter((s) => s.mobId === mobId).map((s) => s.mobTime);
    const n = mobTimes.length;
    out.push({
      mobId,
      spawns: n,
      mapSpawns: spawns.length,
      stops: stops.length,
      lapSeconds: lap,
      killsPerMin: killsPerMinute(lap + LAP_TUNING.killSeconds * n, mobTimes),
      respawnSeconds: refillSeconds(mobTimes),
    });
  }
  return out;
}

function refillSeconds(mobTimes: number[]): number {
  const refilling = mobTimes.filter((t) => t >= 0);
  return refilling.length > 0 ? Math.min(...refilling) : -1;
}

/** One representative node per stop: spawns on the same run within attack reach of the stop's first spawn. */
function clusterStops(g: WalkGraph, nodes: number[]): number[] {
  const byRun = new Map<number, number[]>();
  for (const n of nodes) {
    const run = g.nodes[n]!.run;
    const list = byRun.get(run);
    if (list) list.push(n);
    else byRun.set(run, [n]);
  }
  const stops: number[] = [];
  for (const ns of byRun.values()) {
    ns.sort((a, b) => g.nodes[a]!.x - g.nodes[b]!.x);
    let group = [ns[0]!];
    for (const n of ns.slice(1)) {
      if (g.nodes[n]!.x - g.nodes[group[0]!]!.x <= 2 * LAP_TUNING.reach) {
        group.push(n);
      } else {
        stops.push(group[group.length >> 1]!);
        group = [n];
      }
    }
    stops.push(group[group.length >> 1]!);
  }
  return stops;
}

/**
 * Cost of a short closed tour over an asymmetric distance matrix: nearest
 * neighbour from a few starts, each improved by 2-opt. Not optimal, but laps
 * have tens of stops at most and the score only needs a fair comparison.
 */
export function tourCost(dist: number[][]): number {
  const n = dist.length;
  if (n <= 1) return 0;
  const d = (a: number, b: number) => dist[a]![b]!;
  let best = Infinity;
  for (let start = 0; start < Math.min(n, 4); start++) {
    let order = [start];
    const left = new Set<number>();
    for (let i = 0; i < n; i++) if (i !== start) left.add(i);
    while (left.size > 0) {
      const cur = order[order.length - 1]!;
      let next = -1;
      for (const j of left) if (next === -1 || d(cur, j) < d(cur, next)) next = j;
      order.push(next);
      left.delete(next);
    }
    let improved = true;
    while (improved) {
      improved = false;
      for (let i = 1; i < n - 1; i++) {
        const fwd = [0];
        const bwd = [0];
        for (let k = 0; k + 1 < n; k++) {
          fwd.push(fwd[k]! + d(order[k]!, order[k + 1]!));
          bwd.push(bwd[k]! + d(order[k + 1]!, order[k]!));
        }
        for (let j = i + 1; j < n; j++) {
          const after = order[(j + 1) % n]!;
          const before = order[i - 1]!;
          const old = d(before, order[i]!) + (fwd[j]! - fwd[i]!) + d(order[j]!, after);
          const rev = d(before, order[j]!) + (bwd[j]! - bwd[i]!) + d(order[i]!, after);
          if (rev < old - 1e-9) {
            order = [
              ...order.slice(0, i),
              ...order.slice(i, j + 1).reverse(),
              ...order.slice(j + 1),
            ];
            improved = true;
            break;
          }
        }
      }
    }
    let cost = 0;
    for (let k = 0; k < n; k++) cost += d(order[k]!, order[(k + 1) % n]!);
    best = Math.min(best, cost);
  }
  return best;
}
