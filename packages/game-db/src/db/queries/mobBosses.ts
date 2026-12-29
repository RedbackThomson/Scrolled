import type { Sqlite } from '../sqlite';
import { actsAsBoss } from '../../domain/mobBoss';
import { isEventMap } from '../../domain/mobComparison';

/**
 * Each mob's shortest respawn timer over refilling spawn points on maps a
 * player can walk to (quest instances refill quickly too, so they don't count).
 * Mobs with no such spawn point, or rows from before timers were stored, are absent.
 */
export function respawnSecondsByMob(sql: Sqlite): Map<number, number> {
  const out = new Map<number, number>();
  const rows = sql.selectObjects<{ mob_id: number; map_id: number; respawn_seconds: number }>(
    `SELECT mob_id, map_id, respawn_seconds FROM map_mob_grind
     WHERE respawn_seconds >= 0 AND reachable = 1`,
  );
  for (const r of rows) {
    if (isEventMap(r.map_id)) continue;
    const t = Number(r.respawn_seconds);
    const cur = out.get(r.mob_id);
    if (cur === undefined || t < cur) out.set(r.mob_id, t);
  }
  return out;
}

/** Ids of the mobs that act as bosses under the shared rule (see `domain/mobBoss`). */
export function bossLikeMobIds(sql: Sqlite): Set<number> {
  const respawn = respawnSecondsByMob(sql);
  const out = new Set<number>();
  for (const r of sql.selectObjects<{ id: number }>('SELECT id FROM mobs WHERE is_boss = 1')) {
    if (actsAsBoss({ flagged: true, respawnSeconds: respawn.get(r.id) ?? null })) out.add(r.id);
  }
  return out;
}
