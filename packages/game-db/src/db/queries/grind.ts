import type { Row, Sqlite } from '../sqlite';
import type { GrindScore, MapMobGrindRecord } from '../types';
import type { SpawnRateRule } from '../../serverProfiles/types';
import { grindRating, grindScore, spawnRateFactor, spawnShare } from '../../domain/grindScore';

export function replaceMapMobGrind(sql: Sqlite, rows: MapMobGrindRecord[]): void {
  sql.transaction(() => {
    sql.exec('DELETE FROM map_mob_grind');
    for (const r of rows) {
      sql.exec(
        `INSERT OR REPLACE INTO map_mob_grind
           (map_id, mob_id, spawns, map_spawns, stops, lap_seconds, kills_per_min, reachable)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          r.mapId,
          r.mobId,
          r.spawns,
          r.mapSpawns,
          r.stops,
          r.lapSeconds,
          r.killsPerMin,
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
  reachable: number;
  mob_rate: number | null;
  shared_best: number;
}

// `shared_best` counts the other non-boss mobs whose own best map, by the
// simple spawns × share rule, is this one: maps that suit several mobs at once
// are worth more, and the rule needs no score of its own to settle.
const GRIND_ROWS = `
  WITH ranked AS (
    SELECT g.mob_id, g.map_id,
           ROW_NUMBER() OVER (
             PARTITION BY g.mob_id
             ORDER BY CAST(g.spawns AS REAL) * g.spawns / g.map_spawns DESC, g.map_id ASC
           ) AS rn
    FROM map_mob_grind g
    JOIN mobs mo ON mo.id = g.mob_id
    WHERE mo.is_boss = 0
  ),
  own_best AS (SELECT mob_id, map_id FROM ranked WHERE rn = 1),
  best_count AS (SELECT map_id, COUNT(*) AS n FROM own_best GROUP BY map_id)
  SELECT g.map_id, g.mob_id, g.spawns, g.map_spawns, g.stops, g.lap_seconds,
         g.kills_per_min, g.reachable, m.mob_rate,
         COALESCE(bc.n, 0) - (CASE WHEN ob.map_id = g.map_id THEN 1 ELSE 0 END) AS shared_best
  FROM map_mob_grind g
  LEFT JOIN maps m ON m.id = g.map_id
  LEFT JOIN best_count bc ON bc.map_id = g.map_id
  LEFT JOIN own_best ob ON ob.mob_id = g.mob_id`;

/** Score every row and rate it against the best map of the same mob. */
function scoreRows(rows: GrindRow[], rule: SpawnRateRule): GrindScore[] {
  const scored = rows.map((r) => {
    const inputs = {
      killsPerMin: r.kills_per_min,
      spawns: r.spawns,
      mapSpawns: r.map_spawns,
      sharedBest: Math.max(0, r.shared_best),
      reachable: r.reachable === 1,
      mobRate: r.mob_rate,
    };
    return {
      mapId: r.map_id,
      mobId: r.mob_id,
      spawns: r.spawns,
      mapSpawns: r.map_spawns,
      stops: r.stops,
      lapSeconds: r.lap_seconds,
      killsPerMin: r.kills_per_min,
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

function byScore(a: GrindScore, b: GrindScore): number {
  return b.score - a.score || b.spawns - a.spawns || a.mapId - b.mapId;
}

export function getMobGrindScores(
  sql: Sqlite,
  mobId: number,
  rule: SpawnRateRule = 'ignore',
): GrindScore[] {
  const rows = sql.selectObjects<GrindRow & Row>(`${GRIND_ROWS} WHERE g.mob_id = ?`, [mobId]);
  return scoreRows(rows, rule).sort(byScore);
}

export function getMapGrindScores(
  sql: Sqlite,
  mapId: number,
  rule: SpawnRateRule = 'ignore',
): GrindScore[] {
  // Ratings need each mob's maps elsewhere too, so load every map of every mob here.
  const rows = sql.selectObjects<GrindRow & Row>(
    `${GRIND_ROWS} WHERE g.mob_id IN (SELECT mob_id FROM map_mob_grind WHERE map_id = ?)`,
    [mapId],
  );
  return scoreRows(rows, rule)
    .filter((s) => s.mapId === mapId)
    .sort(byScore);
}
