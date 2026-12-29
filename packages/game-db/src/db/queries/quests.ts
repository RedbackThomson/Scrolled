import type { Sqlite } from '../sqlite';
import type {
  LevelBandCount,
  ListOptsBase,
  PageResult,
  QuestRecord,
  QuestRequirementRecord,
  QuestRequirementWithName,
  QuestRewardRecord,
  QuestRewardWithName,
  QuestSummary,
} from '../types';
import {
  QUEST_ORDER,
  QUEST_ORDER_DEFAULT,
  clampLimit,
  clampOffset,
  resolveOrder,
} from './shared/order';
import { QUEST_FILTER, applyFilters } from './shared/filters';
import { rowToQuest, type QuestRow } from './shared/rowMappers';

export function upsertQuests(sql: Sqlite, quests: QuestRecord[]): number {
  sql.transaction(() => {
    for (const q of quests) {
      sql.exec(
        `INSERT INTO quests (
          id, name, parent, description, start_npc_id, end_npc_id,
          required_level, max_level, required_jobs_json, repeat_wait,
          available_from, available_until,
          reward_exp, reward_meso, reward_fame, source_path
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          name           = excluded.name,
          parent         = excluded.parent,
          description    = excluded.description,
          start_npc_id   = excluded.start_npc_id,
          end_npc_id     = excluded.end_npc_id,
          required_level = excluded.required_level,
          max_level      = excluded.max_level,
          required_jobs_json = excluded.required_jobs_json,
          repeat_wait    = excluded.repeat_wait,
          available_from = excluded.available_from,
          available_until = excluded.available_until,
          reward_exp     = excluded.reward_exp,
          reward_meso    = excluded.reward_meso,
          reward_fame    = excluded.reward_fame,
          source_path    = excluded.source_path`,
        [
          q.id,
          q.name,
          q.parent,
          q.description,
          q.startNpcId,
          q.endNpcId,
          q.requiredLevel,
          q.maxLevel,
          q.requiredJobs === null ? null : JSON.stringify(q.requiredJobs),
          q.repeatWait,
          q.availableFrom,
          q.availableUntil,
          q.rewardExp,
          q.rewardMeso,
          q.rewardFame,
          q.sourcePath,
        ],
      );
    }
  });
  return quests.length;
}

export function getQuest(sql: Sqlite, id: number): QuestRecord | null {
  const row = sql.selectObject<QuestRow>('SELECT * FROM quests WHERE id = ?', [id]);
  return row ? rowToQuest(row) : null;
}

export function getQuestsMany(sql: Sqlite, ids: readonly number[]): QuestRecord[] {
  if (ids.length === 0) return [];
  const placeholders = ids.map(() => '?').join(',');
  return sql
    .selectObjects<QuestRow>(`SELECT * FROM quests WHERE id IN (${placeholders})`, [...ids])
    .map(rowToQuest);
}

export function listQuests(
  sql: Sqlite,
  opts: ListOptsBase & { parent?: string; excludeIds?: readonly number[] } = {},
): PageResult<QuestRecord> {
  const limit = clampLimit(opts.limit);
  const offset = clampOffset(opts.offset);
  const order = resolveOrder(QUEST_ORDER, QUEST_ORDER_DEFAULT, opts.orderBy, opts.dir);
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (opts.search?.trim()) {
    where.push('name LIKE ?');
    params.push(`%${opts.search.trim()}%`);
  }
  if (opts.parent) {
    where.push('parent = ?');
    params.push(opts.parent);
  }
  applyFilters(QUEST_FILTER, opts.filters, where, params);
  if (opts.excludeIds?.length) {
    where.push('id NOT IN (SELECT value FROM json_each(?))');
    params.push(JSON.stringify(opts.excludeIds));
  }
  const clause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  return sql.transaction(() => {
    const total = Number(
      sql.selectValue(
        `SELECT COUNT(*) FROM quests ${clause}`,
        params.length > 0 ? params : undefined,
      ) ?? 0,
    );
    const rows = sql
      .selectObjects<QuestRow>(
        `SELECT * FROM quests ${clause}
         ORDER BY ${order.col} ${order.dir === 'desc' ? 'DESC' : 'ASC'} NULLS LAST, id ASC
         LIMIT ? OFFSET ?`,
        [...params, limit, offset],
      )
      .map(rowToQuest);
    return { rows, total };
  });
}

export function listQuestParents(sql: Sqlite): string[] {
  return sql
    .selectObjects<{
      parent: string;
    }>(
      `SELECT DISTINCT parent FROM quests WHERE parent IS NOT NULL AND parent <> '' ORDER BY parent`,
    )
    .map((r) => r.parent);
}

/**
 * Quest count grouped into required-level bands of `bandSize` (default 10).
 * Quests with `required_level <= 0` or NULL are dropped; the home-page
 * histogram is about the level-gated portion of the quest log.
 */
export function listQuestLevelBandCounts(sql: Sqlite, bandSize = 10): LevelBandCount[] {
  const size = Math.max(1, Math.floor(bandSize));
  const rows = sql.selectObjects<{ band: number; count: number }>(
    `SELECT (required_level / ?) * ? AS band, COUNT(*) AS count
       FROM quests
      WHERE required_level IS NOT NULL AND required_level > 0
      GROUP BY band
      ORDER BY band ASC`,
    [size, size],
  );
  return rows.map((r) => ({ band: Number(r.band), count: Number(r.count) }));
}

export function getQuestRequirements(sql: Sqlite, questId: number): QuestRequirementWithName[] {
  return getQuestRequirementsMany(sql, [questId]);
}

export function getQuestRequirementsMany(
  sql: Sqlite,
  questIds: readonly number[],
): QuestRequirementWithName[] {
  if (questIds.length === 0) return [];
  const placeholders = questIds.map(() => '?').join(',');
  // The display name comes from whichever side of the union the kind points
  // at. We compute it inline with CASE so the result is a single homogenous
  // result set the caller can render directly.
  return sql
    .selectObjects<{
      quest_id: number;
      kind: QuestRequirementRecord['kind'];
      target_id: number | null;
      amount: number | null;
      target_name: string | null;
      target_level: number | null;
    }>(
      `SELECT
         qr.quest_id, qr.kind, qr.target_id, qr.amount,
         CASE qr.kind
           WHEN 'item' THEN COALESCE(i.name, e.name)
           WHEN 'mob'  THEN m.name
           WHEN 'questPre' THEN q.name
           ELSE NULL
         END AS target_name,
         CASE qr.kind
           WHEN 'questPre' THEN q.required_level
           ELSE NULL
         END AS target_level
       FROM quest_requirements qr
       LEFT JOIN items  i ON qr.kind = 'item'     AND i.id = qr.target_id
       LEFT JOIN equips e ON qr.kind = 'item'     AND e.id = qr.target_id
       LEFT JOIN mobs   m ON qr.kind = 'mob'      AND m.id = qr.target_id
       LEFT JOIN quests q ON qr.kind = 'questPre' AND q.id = qr.target_id
       WHERE qr.quest_id IN (${placeholders})
       ORDER BY qr.quest_id, qr.kind, qr.target_id`,
      [...questIds],
    )
    .map((r) => ({
      questId: r.quest_id,
      kind: r.kind,
      targetId: r.target_id,
      amount: r.amount,
      targetName: r.target_name,
      targetLevel: r.target_level,
    }));
}

export function getQuestRewards(sql: Sqlite, questId: number): QuestRewardWithName[] {
  return getQuestRewardsMany(sql, [questId]);
}

export function getQuestRewardsMany(
  sql: Sqlite,
  questIds: readonly number[],
): QuestRewardWithName[] {
  if (questIds.length === 0) return [];
  const placeholders = questIds.map(() => '?').join(',');
  return sql
    .selectObjects<{
      quest_id: number;
      kind: QuestRewardRecord['kind'];
      idx: number;
      target_id: number | null;
      amount: number | null;
      prop: number | null;
      job: number | null;
      gender: number | null;
      period: number | null;
      target_name: string | null;
      target_entity: 'item' | 'equip' | null;
    }>(
      // Items and equips share the `kind='item'` reward slot and an ID
      // space that doesn't overlap between the two tables. `target_entity`
      // tells the UI which side actually matched so it can route the row
      // to the right detail page and icon instead of always assuming items.
      `SELECT
         qr.quest_id, qr.kind, qr.idx, qr.target_id, qr.amount,
         qr.prop, qr.job, qr.gender, qr.period,
         CASE qr.kind
           WHEN 'item' THEN COALESCE(i.name, e.name)
           ELSE NULL
         END AS target_name,
         CASE qr.kind
           WHEN 'item' THEN
             CASE WHEN i.id IS NOT NULL THEN 'item'
                  WHEN e.id IS NOT NULL THEN 'equip'
                  ELSE NULL END
           ELSE NULL
         END AS target_entity
       FROM quest_rewards qr
       LEFT JOIN items  i ON qr.kind = 'item' AND i.id = qr.target_id
       LEFT JOIN equips e ON qr.kind = 'item' AND e.id = qr.target_id
       WHERE qr.quest_id IN (${placeholders})
       ORDER BY qr.quest_id, qr.kind, qr.idx, qr.target_id`,
      [...questIds],
    )
    .map((r) => ({
      questId: r.quest_id,
      kind: r.kind,
      idx: r.idx,
      targetId: r.target_id,
      amount: r.amount,
      prop: r.prop,
      job: r.job,
      gender: r.gender,
      period: r.period,
      targetName: r.target_name,
      targetEntity: r.target_entity,
    }));
}

export function getNpcQuests(sql: Sqlite, npcId: number): QuestSummary[] {
  return sql
    .selectObjects<{
      id: number;
      name: string;
      parent: string | null;
      required_level: number | null;
    }>(
      `SELECT id, name, parent, required_level FROM quests
       WHERE start_npc_id = ? OR end_npc_id = ?
       ORDER BY parent NULLS LAST, name`,
      [npcId, npcId],
    )
    .map((r) => ({
      id: r.id,
      name: r.name,
      parent: r.parent,
      requiredLevel: r.required_level,
    }));
}

export function getItemQuests(sql: Sqlite, itemId: number): QuestSummary[] {
  return sql
    .selectObjects<{
      id: number;
      name: string;
      parent: string | null;
      required_level: number | null;
    }>(
      `SELECT DISTINCT q.id, q.name, q.parent, q.required_level
       FROM quests q
       JOIN quest_requirements qr ON qr.quest_id = q.id
       WHERE qr.kind = 'item' AND qr.target_id = ?
       ORDER BY q.parent NULLS LAST, q.name`,
      [itemId],
    )
    .map((r) => ({
      id: r.id,
      name: r.name,
      parent: r.parent,
      requiredLevel: r.required_level,
    }));
}

/** Quests that hand this item out as a completion reward (`quest_rewards` with
 *  `kind = 'item'`). Item and equip ids share the same target-id space, so the
 *  same function backs both detail pages. */
export function getItemRewardingQuests(sql: Sqlite, itemId: number): QuestSummary[] {
  return sql
    .selectObjects<{
      id: number;
      name: string;
      parent: string | null;
      required_level: number | null;
    }>(
      `SELECT DISTINCT q.id, q.name, q.parent, q.required_level
       FROM quests q
       JOIN quest_rewards r ON r.quest_id = q.id
       WHERE r.kind = 'item' AND r.target_id = ?
       ORDER BY q.parent NULLS LAST, q.name`,
      [itemId],
    )
    .map((r) => ({
      id: r.id,
      name: r.name,
      parent: r.parent,
      requiredLevel: r.required_level,
    }));
}

export function getMobQuests(sql: Sqlite, mobId: number): QuestSummary[] {
  return sql
    .selectObjects<{
      id: number;
      name: string;
      parent: string | null;
      required_level: number | null;
    }>(
      `SELECT DISTINCT q.id, q.name, q.parent, q.required_level
       FROM quests q
       JOIN quest_requirements qr ON qr.quest_id = q.id
       WHERE qr.kind = 'mob' AND qr.target_id = ?
       ORDER BY q.parent NULLS LAST, q.name`,
      [mobId],
    )
    .map((r) => ({
      id: r.id,
      name: r.name,
      parent: r.parent,
      requiredLevel: r.required_level,
    }));
}

export function replaceQuestRelations(
  sql: Sqlite,
  rows: {
    requirements: QuestRequirementRecord[];
    rewards: QuestRewardRecord[];
  },
): void {
  // Wipe rows for every quest mentioned in either list so re-extracts
  // don't leave stale joins. Same pattern as replaceMapLife.
  const questIds = new Set<number>();
  for (const r of rows.requirements) questIds.add(r.questId);
  for (const r of rows.rewards) questIds.add(r.questId);
  sql.transaction(() => {
    for (const id of questIds) {
      sql.exec('DELETE FROM quest_requirements WHERE quest_id = ?', [id]);
      sql.exec('DELETE FROM quest_rewards      WHERE quest_id = ?', [id]);
    }
    for (const r of rows.requirements) {
      sql.exec(
        `INSERT OR REPLACE INTO quest_requirements (quest_id, kind, target_id, amount)
         VALUES (?, ?, ?, ?)`,
        [r.questId, r.kind, r.targetId, r.amount],
      );
    }
    for (const r of rows.rewards) {
      sql.exec(
        `INSERT OR REPLACE INTO quest_rewards
           (quest_id, kind, idx, target_id, amount, prop, job, gender, period)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [r.questId, r.kind, r.idx, r.targetId, r.amount, r.prop, r.job, r.gender, r.period],
      );
    }
  });
}

/**
 * A `questPre` requirement counts as "finish this first" only with state 2.
 * State 0 means the other quest must not have been started and 1 that it must
 * be under way, which a finished-quest tick can't express either way.
 */
function finishedFirst(alias: string): string {
  return `${alias}.kind = 'questPre' AND ${alias}.amount = 2 AND ${alias}.target_id IS NOT NULL`;
}

/** Every quest that must be finished before this one, however far back. */
export function getQuestPrerequisiteClosure(sql: Sqlite, questId: number): number[] {
  return sql
    .selectObjects<{ id: number }>(
      `WITH RECURSIVE pre(id) AS (
         SELECT q.target_id FROM quest_requirements q WHERE q.quest_id = ? AND ${finishedFirst('q')}
         UNION
         SELECT r.target_id FROM quest_requirements r JOIN pre ON r.quest_id = pre.id
         WHERE ${finishedFirst('r')}
       )
       SELECT id FROM pre WHERE id <> ? ORDER BY id`,
      [questId, questId],
    )
    .map((r) => Number(r.id));
}

/** The quests each given quest needs finished first, one step back. */
export function getQuestPrerequisitesMany(
  sql: Sqlite,
  questIds: readonly number[],
): Record<number, number[]> {
  const out: Record<number, number[]> = {};
  if (questIds.length === 0) return out;
  for (const r of sql.selectObjects<{ quest_id: number; target_id: number }>(
    `SELECT q.quest_id, q.target_id FROM quest_requirements q
     WHERE ${finishedFirst('q')} AND q.quest_id IN (SELECT value FROM json_each(?))`,
    [JSON.stringify(questIds)],
  )) {
    (out[Number(r.quest_id)] ??= []).push(Number(r.target_id));
  }
  return out;
}
