import type { Row, Sqlite } from '../sqlite';
import type { GrindScore, MapMobGrindRecord } from '../types';
import type { SpawnRateRule } from '../../serverProfiles/types';
import { bossLikeMobIds } from './mobBosses';
import { grindRating, grindScore, spawnRateFactor, spawnShare } from '../../domain/grindScore';

export function replaceMapMobGrind(sql: Sqlite, rows: MapMobGrindRecord[]): void {
  sql.transaction(() => {
    sql.exec('DELETE FROM map_mob_grind');
    for (const r of rows) {
      sql.exec(
        `INSERT OR REPLACE INTO map_mob_grind
           (map_id, mob_id, spawns, map_spawns, stops, lap_seconds, kills_per_min,
            respawn_seconds, reachable)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          r.mapId,
          r.mobId,
          r.spawns,
          r.mapSpawns,
          r.stops,
          r.lapSeconds,
          r.killsPerMin,
          r.respawnSeconds,
          r.reachable ? 1 : 0,
        ],
      );
    }
  });
}

interface GrindRow {
  map_id: number;
  mob_id: number;
  spawns: number;
  map_spawns: number;
  stops: number;
  lap_seconds: number;
  kills_per_min: number;
  respawn_seconds: number | null;
  reachable: number;
  mob_rate: number | null;
}

const GRIND_ROWS = `
  SELECT g.map_id, g.mob_id, g.spawns, g.map_spawns, g.stops, g.lap_seconds,
         g.kills_per_min, g.respawn_seconds, g.reachable, m.mob_rate
  FROM map_mob_grind g
  LEFT JOIN maps m ON m.id = g.map_id`;

const inputsOf = (r: GrindRow, sharedBest: number) => ({
  killsPerMin: r.kills_per_min,
  spawns: r.spawns,
  mapSpawns: r.map_spawns,
  sharedBest,
  reachable: r.reachable === 1,
  mobRate: r.mob_rate,
});

/**
 * Score every row and rate it against the best map of the same mob.
 * `sharedBest` counts the other mobs whose own best map, by the same score
 * without that bonus, is this one: a map that suits several mobs at once is
 * worth more. Mobs that act as bosses (`domain/mobBoss`) don't count. That
 * needs every row, so this always scores the whole table.
 */
function scoreAll(
  rows: GrindRow[],
  rule: SpawnRateRule,
  bossLike: ReadonlySet<number>,
): GrindScore[] {
  const ownBest = new Map<number, { row: GrindRow; base: number }>();
  for (const r of rows) {
    const base = grindScore(inputsOf(r, 0), rule);
    const cur = ownBest.get(r.mob_id);
    const better =
      !cur ||
      base > cur.base ||
      (base === cur.base &&
        (r.spawns > cur.row.spawns || (r.spawns === cur.row.spawns && r.map_id < cur.row.map_id)));
    if (better) ownBest.set(r.mob_id, { row: r, base });
  }
  const bestFor = new Map<number, number>();
  for (const { row } of ownBest.values()) {
    if (bossLike.has(row.mob_id)) continue;
    bestFor.set(row.map_id, (bestFor.get(row.map_id) ?? 0) + 1);
  }

  const scored = rows.map((r) => {
    const own = !bossLike.has(r.mob_id) && ownBest.get(r.mob_id)?.row.map_id === r.map_id ? 1 : 0;
    const inputs = inputsOf(r, (bestFor.get(r.map_id) ?? 0) - own);
    return {
      mapId: r.map_id,
      mobId: r.mob_id,
      spawns: r.spawns,
      mapSpawns: r.map_spawns,
      stops: r.stops,
      lapSeconds: r.lap_seconds,
      killsPerMin: r.kills_per_min,
      respawnSeconds: r.respawn_seconds,
      reachable: inputs.reachable,
      mobRate: r.mob_rate,
      spawnRateFactor: spawnRateFactor(rule, r.mob_rate),
      share: spawnShare(inputs),
      sharedBest: inputs.sharedBest,
      score: grindScore(inputs, rule),
    };
  });
  const bestByMob = new Map<number, number>();
  for (const s of scored) bestByMob.set(s.mobId, Math.max(bestByMob.get(s.mobId) ?? 0, s.score));
  return scored.map((s) => {
    const best = bestByMob.get(s.mobId) ?? 0;
    return { ...s, rating: grindRating(s.score, best), best: best > 0 && s.score >= best };
  });
}

/** Every grind row in the library, scored. */
export function scoreAllRows(sql: Sqlite, rule: SpawnRateRule): GrindScore[] {
  const rows = sql.selectObjects<GrindRow & Row>(GRIND_ROWS);
  return scoreAll(rows, rule, bossLikeMobIds(sql));
}

function byScore(a: GrindScore, b: GrindScore): number {
  return b.score - a.score || b.spawns - a.spawns || a.mapId - b.mapId;
}

export function getMobGrindScores(
  sql: Sqlite,
  mobId: number,
  rule: SpawnRateRule = 'ignore',
): GrindScore[] {
  return scoreAllRows(sql, rule)
    .filter((s) => s.mobId === mobId)
    .sort(byScore);
}

export function getMapGrindScores(
  sql: Sqlite,
  mapId: number,
  rule: SpawnRateRule = 'ignore',
): GrindScore[] {
  return scoreAllRows(sql, rule)
    .filter((s) => s.mapId === mapId)
    .sort(byScore);
}
