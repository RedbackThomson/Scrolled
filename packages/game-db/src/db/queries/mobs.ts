import type { Sqlite } from '../sqlite';
import type {
  ListOptsBase,
  MobBookMapRecord,
  MobDropRecord,
  MobDropWithName,
  MobMapAppearance,
  MobComparison,
  MobComparisonMetric,
  MobRecord,
  MobView,
  MobSpawnSource,
  MobSpawnTarget,
  MobSummonRecord,
  MobSummonSource,
  PageResult,
} from '../types';
import {
  compareMob,
  selectComparablePopulation,
  type ComparableMob,
} from '../../domain/mobComparison';
import { actsAsBossSql, bossLikeMobIds } from './mobBosses';
import {
  MOB_ORDER,
  MOB_ORDER_DEFAULT,
  clampLimit,
  clampOffset,
  resolveOrder,
} from './shared/order';
import { MOB_FILTER, applyFilters } from './shared/filters';
import { rowToMap, rowToMob, type MapRow, type MobRow } from './shared/rowMappers';

export function upsertMobs(sql: Sqlite, mobs: MobRecord[]): number {
  sql.transaction(() => {
    for (const m of mobs) {
      sql.exec(
        `INSERT INTO mobs (
          id, name, level, hp, mp, exp, is_boss,
          element_attack, element_defenses_json,
          magic_defense, physical_defense, avoidability, accuracy,
          icon_path, icon_data, source_path
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          name                  = excluded.name,
          level                 = excluded.level,
          hp                    = excluded.hp,
          mp                    = excluded.mp,
          exp                   = excluded.exp,
          is_boss               = excluded.is_boss,
          element_attack        = excluded.element_attack,
          element_defenses_json = excluded.element_defenses_json,
          magic_defense         = excluded.magic_defense,
          physical_defense      = excluded.physical_defense,
          avoidability          = excluded.avoidability,
          accuracy              = excluded.accuracy,
          icon_path             = excluded.icon_path,
          -- Preserve a previously-decoded icon when this run produced
          -- none (e.g. transient decode failure on one mob).
          icon_data             = COALESCE(excluded.icon_data, mobs.icon_data),
          source_path           = excluded.source_path`,
        [
          m.id,
          m.name,
          m.level,
          m.hp,
          m.mp,
          m.exp,
          m.isBoss ? 1 : 0,
          m.elementAttack,
          m.elementDefensesJson,
          m.magicDefense,
          m.physicalDefense,
          m.avoidability,
          m.accuracy,
          m.iconPath,
          m.iconData,
          m.sourcePath,
        ],
      );
    }
  });
  return mobs.length;
}

export function getMobIcon(sql: Sqlite, id: number): Uint8Array | null {
  const row = sql.selectObject<{ icon_data: Uint8Array | null }>(
    'SELECT icon_data FROM main.mobs WHERE id = ?',
    [id],
  );
  return row?.icon_data ?? null;
}

export function getMob(sql: Sqlite, id: number): MobView | null {
  const row = sql.selectObject<MobRow>(
    `SELECT mobs.*, ${actsAsBossSql('mobs')} AS acts_as_boss FROM main.mobs AS mobs WHERE id = ?`,
    [id],
  );
  return row ? rowToMob(row) : null;
}

export function listMobs(sql: Sqlite, opts: ListOptsBase = {}): PageResult<MobView> {
  const limit = clampLimit(opts.limit);
  const offset = clampOffset(opts.offset);
  const order = resolveOrder(MOB_ORDER, MOB_ORDER_DEFAULT, opts.orderBy, opts.dir);
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (opts.search?.trim()) {
    where.push('name LIKE ?');
    params.push(`%${opts.search.trim()}%`);
  }
  applyFilters(MOB_FILTER, opts.filters, where, params);
  const clause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  // Skip icon_data — fetched separately via getMobIcon for the rows
  // the UI ends up rendering, so we don't drag MBs into every list call.
  return sql.transaction(() => {
    const total = Number(
      sql.selectValue(
        `SELECT COUNT(*) FROM mobs ${clause}`,
        params.length > 0 ? params : undefined,
      ) ?? 0,
    );
    const rows = sql
      .selectObjects<MobRow>(
        `SELECT id, name, level, hp, mp, exp, is_boss, ${actsAsBossSql('mobs')} AS acts_as_boss,
                element_attack,
                element_defenses_json, magic_defense, physical_defense,
                avoidability, accuracy, icon_path, NULL AS icon_data, source_path
         FROM mobs ${clause}
         ORDER BY ${order.col} ${order.dir === 'desc' ? 'DESC' : 'ASC'} NULLS LAST, id ASC
         LIMIT ? OFFSET ?`,
        [...params, limit, offset],
      )
      .map(rowToMob);
    return { rows, total };
  });
}

export function getMobDrops(sql: Sqlite, mobId: number): MobDropWithName[] {
  // item_id can match either items.id or equips.id; coalesce a single
  // name + entity kind so the UI can route the link to the right page.
  return sql
    .selectObjects<{
      mob_id: number;
      item_id: number;
      item_name: string | null;
      equip_name: string | null;
    }>(
      `SELECT d.mob_id, d.item_id, i.name AS item_name, e.name AS equip_name
       FROM mob_drops d
       LEFT JOIN items  i ON i.id = d.item_id
       LEFT JOIN equips e ON e.id = d.item_id
       WHERE d.mob_id = ?
       ORDER BY COALESCE(i.name, e.name) NULLS LAST, d.item_id`,
      [mobId],
    )
    .map((r) => ({
      mobId: r.mob_id,
      itemId: r.item_id,
      itemName: r.item_name ?? r.equip_name,
      entity: r.item_name ? 'item' : r.equip_name ? 'equip' : null,
    }));
}

export function getItemDroppedBy(
  sql: Sqlite,
  itemId: number,
): { mobId: number; name: string; level: number | null }[] {
  return sql
    .selectObjects<{ mob_id: number; name: string; level: number | null }>(
      `SELECT d.mob_id, m.name, m.level
       FROM mob_drops d INNER JOIN mobs m ON m.id = d.mob_id
       WHERE d.item_id = ?
       ORDER BY m.level NULLS LAST, m.name`,
      [itemId],
    )
    .map((r) => ({ mobId: r.mob_id, name: r.name, level: r.level }));
}

export function getMobMaps(sql: Sqlite, mobId: number): MobMapAppearance[] {
  return sql
    .selectObjects<MapRow & { spawn_count: number | null }>(
      `SELECT m.id, m.name, m.street_name, m.return_map_id, m.forced_return_map_id,
              m.field_limit, m.mob_rate, m.minimap_path, NULL AS minimap_data,
              m.minimap_center_x, m.minimap_center_y, m.minimap_width, m.minimap_height,
              m.minimap_mag, m.source_path,
              mm.count AS spawn_count
       FROM maps m
       JOIN map_mobs mm ON mm.map_id = m.id
       WHERE mm.mob_id = ?
       UNION ALL
       -- Maps where it only comes out of another spawn (a box, a transforming form).
       SELECT m.id, m.name, m.street_name, m.return_map_id, m.forced_return_map_id,
              m.field_limit, m.mob_rate, m.minimap_path, NULL AS minimap_data,
              m.minimap_center_x, m.minimap_center_y, m.minimap_width, m.minimap_height,
              m.minimap_mag, m.source_path,
              g.spawns AS spawn_count
       FROM maps m
       JOIN map_mob_grind g ON g.map_id = m.id
       WHERE g.mob_id = ?
         AND NOT EXISTS (SELECT 1 FROM map_mobs mm WHERE mm.map_id = g.map_id AND mm.mob_id = g.mob_id)
       ORDER BY 2`,
      [mobId, mobId],
    )
    .map((r) => ({ ...rowToMap(r), spawnCount: r.spawn_count }));
}

export function getMobSummonedFrom(sql: Sqlite, mobId: number): MobSummonSource[] {
  // Summoning sacks keep their spawn table as JSON ({mobId,prob} entries) in
  // consumable_specs.summon_mob_json. Expanding it with json_each is a small
  // scan (only summon items have the column) — fine at this scale and not
  // index-backed by design. The same mob can appear multiple times in one
  // sack (one entry per spawn), so COUNT(*) is the spawn count.
  return sql
    .selectObjects<{ item_id: number; name: string; spawn_count: number; prob: number | null }>(
      `SELECT i.id AS item_id, i.name,
              COUNT(*) AS spawn_count,
              MAX(json_extract(je.value, '$.prob')) AS prob
       FROM consumable_specs cs
       CROSS JOIN json_each(cs.summon_mob_json) je
       JOIN items i ON i.id = cs.item_id
       WHERE cs.summon_mob_json IS NOT NULL
         AND json_extract(je.value, '$.mobId') = ?
       GROUP BY i.id, i.name
       ORDER BY i.name`,
      [mobId],
    )
    .map((r) => ({
      itemId: r.item_id,
      name: r.name,
      spawnCount: Number(r.spawn_count),
      prob: r.prob,
    }));
}

/**
 * Merge a mob's monster book maps into `map_mobs` as rows with no spawn count.
 * Rows the map data already spawns keep their real count; re-running replaces
 * only the count-less rows, so this and map extraction can run in either order.
 */
export function replaceMobBookMaps(sql: Sqlite, rows: MobBookMapRecord[]): void {
  const mobIds = new Set<number>();
  for (const r of rows) mobIds.add(r.mobId);
  sql.transaction(() => {
    for (const id of mobIds) {
      sql.exec('DELETE FROM map_mobs WHERE mob_id = ? AND count IS NULL', [id]);
    }
    for (const r of rows) {
      sql.exec('INSERT OR IGNORE INTO map_mobs (map_id, mob_id, count) VALUES (?, ?, NULL)', [
        r.mapId,
        r.mobId,
      ]);
    }
  });
}

export function replaceMobDrops(sql: Sqlite, drops: MobDropRecord[]): void {
  // Collect distinct mob IDs so we delete their prior drop rows before
  // reinserting; mirrors `replaceMapLife`'s approach.
  const mobIds = new Set<number>();
  for (const d of drops) mobIds.add(d.mobId);
  sql.transaction(() => {
    for (const id of mobIds) {
      sql.exec('DELETE FROM mob_drops WHERE mob_id = ?', [id]);
    }
    for (const d of drops) {
      sql.exec('INSERT OR REPLACE INTO mob_drops (mob_id, item_id) VALUES (?, ?)', [
        d.mobId,
        d.itemId,
      ]);
    }
  });
}

export function getMobSpawnedBy(sql: Sqlite, mobId: number): MobSpawnSource[] {
  return sql
    .selectObjects<{ parent_id: number; name: string; level: number | null; kind: string }>(
      `SELECT s.parent_id, m.name, m.level, s.kind
       FROM mob_summons s JOIN mobs m ON m.id = s.parent_id
       WHERE s.child_id = ?
       ORDER BY m.name, s.parent_id, s.kind`,
      [mobId],
    )
    .map((r) => ({
      mobId: r.parent_id,
      name: r.name,
      level: r.level,
      kind: r.kind === 'revive' ? 'revive' : 'summon',
    }));
}

export function getMobSpawns(sql: Sqlite, mobId: number): MobSpawnTarget[] {
  return sql
    .selectObjects<{
      child_id: number;
      name: string;
      level: number | null;
      kind: string;
      count: number;
    }>(
      `SELECT s.child_id, m.name, m.level, s.kind, s.count
       FROM mob_summons s JOIN mobs m ON m.id = s.child_id
       WHERE s.parent_id = ?
       ORDER BY s.kind = 'summon', m.name, s.child_id`,
      [mobId],
    )
    .map((r) => ({
      mobId: r.child_id,
      name: r.name,
      level: r.level,
      kind: r.kind === 'revive' ? 'revive' : 'summon',
      count: Number(r.count),
    }));
}

export function replaceMobSummons(sql: Sqlite, summons: MobSummonRecord[]): void {
  const parents = new Set(summons.map((s) => s.parentId));
  sql.transaction(() => {
    for (const id of parents) sql.exec('DELETE FROM mob_summons WHERE parent_id = ?', [id]);
    for (const s of summons) {
      sql.exec(
        'INSERT OR IGNORE INTO mob_summons (parent_id, child_id, kind, count) VALUES (?, ?, ?, ?)',
        [s.parentId, s.childId, s.kind, s.count],
      );
    }
  });
}

/** The mobs fair to compare (see `domain/mobComparison`), loaded from the library. */
export function loadComparablePopulation(sql: Sqlite): ComparableMob[] {
  return sql.transaction(() => {
    const bossLike = bossLikeMobIds(sql);
    return selectComparablePopulation({
      mobs: sql
        .selectObjects<{
          id: number;
          name: string;
          level: number | null;
          hp: number | null;
          exp: number | null;
        }>('SELECT id, name, level, hp, exp FROM mobs')
        .map((r) => ({ ...r, actsAsBoss: bossLike.has(r.id) })),
      spawns: sql
        // Monster book rows (no count) say where a mob lives, not where it spawns.
        .selectObjects<{ mob_id: number; map_id: number }>(
          'SELECT DISTINCT mob_id, map_id FROM map_mobs WHERE count IS NOT NULL',
        )
        .map((r) => ({ mobId: r.mob_id, mapId: r.map_id })),
      summons: sql
        .selectObjects<{
          parent_id: number;
          child_id: number;
        }>('SELECT DISTINCT parent_id, child_id FROM mob_summons')
        .map((r) => ({ parentId: r.parent_id, childId: r.child_id })),
    });
  });
}

export function getMobComparison(
  sql: Sqlite,
  mobId: number,
  metric: MobComparisonMetric,
): MobComparison | null {
  return compareMob(loadComparablePopulation(sql), mobId, metric);
}
