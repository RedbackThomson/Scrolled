// Picks for a character's home page. Suggestions may be picky: they leave out
// what a player probably can't do, and say how much they left out. Lists and
// search never apply these rules.

import type { Row, Sqlite } from '../sqlite';
import type {
  QuestSuggestion,
  QuestSuggestionInput,
  QuestSuggestions,
  TrainingSuggestion,
  TrainingSuggestionInput,
  WorldMapArea,
} from '../types';

interface QuestCandidateRow extends Row {
  id: number;
  name: string;
  required_level: number | null;
  reward_exp: number | null;
  start_npc_id: number | null;
  start_npc_name: string | null;
  start_npc_placed: number;
  available_until: string | null;
  follows_done: number;
  open_prerequisites: number;
}

/**
 * Quests the character can start now: near their level, open to their class,
 * not finished, with every finish-first prerequisite ticked. The next step of a
 * chain they've started comes first, then the rest by EXP.
 */
export function getQuestSuggestions(sql: Sqlite, input: QuestSuggestionInput): QuestSuggestions {
  const done = JSON.stringify(input.doneIds);
  const rows = sql.selectObjects<QuestCandidateRow>(
    `WITH done(id) AS (SELECT value FROM json_each(?)),
     pre AS (
       SELECT r.quest_id, r.target_id FROM quest_requirements r
       WHERE r.kind = 'questPre' AND r.amount = 2 AND r.target_id IS NOT NULL
     )
     SELECT q.id, q.name, q.required_level, q.reward_exp, q.start_npc_id, q.available_until,
            n.name AS start_npc_name,
            EXISTS (SELECT 1 FROM map_npcs mn WHERE mn.npc_id = q.start_npc_id) AS start_npc_placed,
            EXISTS (SELECT 1 FROM pre JOIN done ON done.id = pre.target_id
                    WHERE pre.quest_id = q.id) AS follows_done,
            (SELECT COUNT(*) FROM pre WHERE pre.quest_id = q.id
               AND pre.target_id NOT IN (SELECT id FROM done)) AS open_prerequisites
     FROM quests q
     LEFT JOIN npcs n ON n.id = q.start_npc_id
     WHERE q.id NOT IN (SELECT id FROM done)
       AND (q.max_level IS NULL OR q.max_level >= ?)
       AND (? IS NULL OR q.required_jobs_json IS NULL
            OR EXISTS (SELECT 1 FROM json_each(q.required_jobs_json) j WHERE j.value = ?))
       AND q.required_level BETWEEN ? AND ?`,
    [done, input.level, input.jobId, input.jobId, input.minLevel, input.level],
  );

  const ready = rows.filter((r) => Number(r.open_prerequisites) === 0);
  const shown: QuestSuggestion[] = [];
  const leftOut: QuestSuggestions['leftOut'] = [];
  for (const r of ready) {
    const ended = r.available_until != null && r.available_until < input.now;
    const unplaced = !Number(r.start_npc_placed);
    if (ended || unplaced) {
      leftOut.push({ id: Number(r.id), name: r.name, reason: ended ? 'ended' : 'noStartNpc' });
      continue;
    }
    shown.push({
      id: Number(r.id),
      name: r.name,
      requiredLevel: r.required_level == null ? null : Number(r.required_level),
      rewardExp: r.reward_exp == null ? null : Number(r.reward_exp),
      startNpcName: r.start_npc_name,
      nextInChain: Number(r.follows_done) === 1,
    });
  }
  shown.sort(
    (a, b) =>
      Number(b.nextInChain) - Number(a.nextInChain) || (b.rewardExp ?? 0) - (a.rewardExp ?? 0),
  );
  leftOut.sort((a, b) => a.name.localeCompare(b.name));
  return {
    quests: shown.slice(0, input.limit),
    readyCount: shown.length,
    lockedCount: rows.length - ready.length,
    leftOut,
  };
}

/**
 * Mobs near the character's level that spawn somewhere known, best EXP per HP
 * first. Bosses are left out; mobs sharing a name keep their best entry.
 */
export function getTrainingSuggestions(
  sql: Sqlite,
  input: TrainingSuggestionInput,
): TrainingSuggestion[] {
  const rows = sql.selectObjects<{
    id: number;
    name: string;
    level: number;
    hp: number;
    exp: number;
  }>(
    `SELECT m.id, m.name, m.level, m.hp, m.exp FROM mobs m
     WHERE m.level BETWEEN ? AND ?
       AND COALESCE(m.is_boss, 0) = 0
       AND m.exp > 0 AND m.hp > 0
       AND EXISTS (SELECT 1 FROM map_mobs mm WHERE mm.mob_id = m.id AND mm.count > 0)
     ORDER BY CAST(m.exp AS REAL) / m.hp DESC, m.level DESC, m.id`,
    [input.minLevel, input.maxLevel],
  );
  const seen = new Set<string>();
  const picked: TrainingSuggestion[] = [];
  for (const r of rows) {
    if (seen.has(r.name)) continue;
    seen.add(r.name);
    const maps = sql
      .selectObjects<{ id: number; name: string | null }>(
        `SELECT mm.map_id AS id, mp.name FROM map_mobs mm
         LEFT JOIN maps mp ON mp.id = mm.map_id
         WHERE mm.mob_id = ? AND mm.count > 0
         ORDER BY mm.count DESC, mm.map_id LIMIT 2`,
        [r.id],
      )
      .map((m) => ({ id: Number(m.id), name: m.name }));
    picked.push({
      id: Number(r.id),
      name: r.name,
      level: Number(r.level),
      hp: Number(r.hp),
      exp: Number(r.exp),
      maps,
    });
    if (picked.length >= input.limit) break;
  }
  return picked;
}

/** World maps that are the parent of another, other than themselves: the overview map. */
const ROOT_WORLD_MAPS = `SELECT w.id FROM world_maps w
  WHERE w.parent_id IS NULL
    AND EXISTS (SELECT 1 FROM world_maps c WHERE c.parent_id = w.id AND c.id <> w.id)`;

/** Each map's area: the marker on the overview world map that lists it. */
export const MAP_AREA_EXPR = `(SELECT a.marker_id FROM world_map_marker_maps a
  JOIN world_map_markers k ON k.id = a.marker_id
  WHERE a.map_id = maps.id AND k.world_map_id IN (${ROOT_WORLD_MAPS})
  ORDER BY a.marker_id LIMIT 1)`;

/**
 * The places on the game's overview world map, each named after its first map
 * and counted by the maps it lists. Empty when the dataset has no world map.
 */
export function listWorldMapAreas(sql: Sqlite): WorldMapArea[] {
  return sql
    .selectObjects<{ id: string; name: string | null; title: string | null; maps: number }>(
      `SELECT k.id, k.title,
              (SELECT mp.name FROM world_map_marker_maps a JOIN maps mp ON mp.id = a.map_id
               WHERE a.marker_id = k.id ORDER BY a.map_index LIMIT 1) AS name,
              (SELECT COUNT(*) FROM world_map_marker_maps a JOIN maps mp ON mp.id = a.map_id
               WHERE a.marker_id = k.id) AS maps
       FROM world_map_markers k
       WHERE k.world_map_id IN (${ROOT_WORLD_MAPS})
       ORDER BY k.marker_index`,
    )
    .filter((r) => (r.title ?? r.name) && Number(r.maps) > 0)
    .map((r) => ({ id: String(r.id), name: (r.title ?? r.name)!, mapCount: Number(r.maps) }));
}
