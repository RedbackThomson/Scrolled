import type { Sqlite } from '../sqlite';
import { FIELD_GROUP_MIN, FIELD_RESPAWN_MAX_SECONDS } from '../../domain/mobBoss';
import { EVENT_MAP_BLOCKS, EVENT_MAP_RANGE } from '../../domain/mobComparison';

/**
 * SQL that is 1 when the mob row `alias` acts as a boss (see `domain/mobBoss`).
 * The one definition of the rule, so lists, filters, pages and rankings agree.
 */
export function actsAsBossSql(alias: string): string {
  const notEvent =
    `(g.map_id / 1000000) NOT IN (${[...EVENT_MAP_BLOCKS].join(', ')})` +
    ` AND NOT (g.map_id >= ${EVENT_MAP_RANGE[0]} AND g.map_id < ${EVENT_MAP_RANGE[1]})`;
  const byRule = `(${alias}.is_boss = 1 AND NOT EXISTS (
    SELECT 1 FROM map_mob_grind g
    WHERE g.mob_id = ${alias}.id AND g.reachable = 1
      AND g.respawn_seconds BETWEEN 0 AND ${FIELD_RESPAWN_MAX_SECONDS}
      AND g.spawns >= ${FIELD_GROUP_MIN}
      AND ${notEvent}))`;
  // A dataset author who corrected the flag knows better than the rule.
  return `(CASE WHEN EXISTS (
    SELECT 1 FROM main.content_edits e
    WHERE e.kind = 'mob' AND e.id = ${alias}.id AND e.field = 'boss'
  ) THEN ${alias}.is_boss = 1 ELSE ${byRule} END)`;
}

/** Ids of the mobs that act as bosses. */
export function bossLikeMobIds(sql: Sqlite): Set<number> {
  return new Set(
    sql
      .selectObjects<{ id: number }>(`SELECT m.id FROM mobs m WHERE ${actsAsBossSql('m')}`)
      .map((r) => Number(r.id)),
  );
}
