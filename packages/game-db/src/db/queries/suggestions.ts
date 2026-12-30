// Picks for a character's home page. Suggestions may be picky: they leave out
// what a player probably can't do, and say how much they left out. Lists and
// search never apply these rules.

import type { Row, Sqlite } from '../sqlite';
import { bandPercentile, scoreMobs } from '../../domain/mobComparison';
import { levelsAbove, rankTrainingSpots, type TrainingCandidate } from '../../domain/trainingSpots';
import { scoreAllRows } from './grind';
import type { SpawnRateRule } from '../../serverProfiles/types';
import { loadComparablePopulation } from './mobs';
import { ROOT_WORLD_MAPS } from './shared/mapArea';
import type {
  QuestStartBlocker,
  QuestSuggestion,
  QuestSuggestionInput,
  QuestSuggestions,
  StartableQuestInput,
  GrindScore,
  TrainingSuggestionInput,
  TrainingSuggestions,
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

interface CharacterQuestState {
  level: number;
  jobId: number | null;
  doneIds: readonly number[];
}

/** Either the quests near the character's level, or a given set of quests. */
type CandidateScope = { minLevel: number } | { questIds: readonly number[] };

/**
 * Unfinished quests open to the character's class and level, with what still
 * stands in the way of each. Both the home page and the chain pages decide
 * "can start now" from this, so they can't disagree.
 */
function questCandidates(
  sql: Sqlite,
  state: CharacterQuestState,
  scope: CandidateScope,
): QuestCandidateRow[] {
  const inScope =
    'minLevel' in scope
      ? 'q.required_level BETWEEN ? AND ?'
      : 'q.id IN (SELECT value FROM json_each(?)) AND COALESCE(q.required_level, 0) <= ?';
  const scopeParams =
    'minLevel' in scope
      ? [scope.minLevel, state.level]
      : [JSON.stringify(scope.questIds), state.level];
  return sql.selectObjects<QuestCandidateRow>(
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
       AND ${inScope}`,
    [JSON.stringify(state.doneIds), state.level, state.jobId, state.jobId, ...scopeParams],
  );
}

/** Why a candidate can't be started now, or null when it can. */
function startBlocker(r: QuestCandidateRow, now: string): 'locked' | 'ended' | 'noStartNpc' | null {
  if (Number(r.open_prerequisites) > 0) return 'locked';
  if (r.available_until != null && r.available_until < now) return 'ended';
  if (!Number(r.start_npc_placed)) return 'noStartNpc';
  return null;
}

/**
 * Quests the character can start now: near their level, open to their class,
 * not finished, with every finish-first prerequisite ticked. The next step of a
 * chain they've started comes first, then the rest by EXP.
 */
export function getQuestSuggestions(sql: Sqlite, input: QuestSuggestionInput): QuestSuggestions {
  const rows = questCandidates(sql, input, { minLevel: input.minLevel });
  const shown: QuestSuggestion[] = [];
  const leftOut: QuestSuggestions['leftOut'] = [];
  let lockedCount = 0;
  for (const r of rows) {
    const blocker = startBlocker(r, input.now);
    if (blocker === 'locked') {
      lockedCount += 1;
      continue;
    }
    if (blocker) {
      leftOut.push({ id: Number(r.id), name: r.name, reason: blocker });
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
  return { quests: shown.slice(0, input.limit), readyCount: shown.length, lockedCount, leftOut };
}

/** Which of the given quests the character can start now, by the home page's rules. */
export function getStartableQuestIds(sql: Sqlite, input: StartableQuestInput): number[] {
  return questCandidates(sql, input, { questIds: input.questIds })
    .filter((r) => startBlocker(r, input.now) === null)
    .map((r) => Number(r.id));
}

interface BlockerRow extends Row {
  id: number;
  required_level: number | null;
  max_level: number | null;
  job_ok: number;
  required_jobs_json: string | null;
  available_until: string | null;
  start_npc_placed: number;
  pre_id: number | null;
  pre_name: string | null;
}

/** Why each unfinished quest can't be started, by the same rules as {@link getStartableQuestIds}. */
export function getQuestStartBlockers(
  sql: Sqlite,
  input: StartableQuestInput,
): QuestStartBlocker[] {
  const rows = sql.selectObjects<BlockerRow>(
    `WITH done(id) AS (SELECT value FROM json_each(?)),
     open_pre AS (
       SELECT r.quest_id, r.target_id FROM quest_requirements r
       WHERE r.kind = 'questPre' AND r.amount = 2 AND r.target_id IS NOT NULL
         AND r.target_id NOT IN (SELECT id FROM done)
     )
     SELECT q.id, q.required_level, q.max_level, q.available_until, q.required_jobs_json,
            (? IS NULL OR q.required_jobs_json IS NULL
             OR EXISTS (SELECT 1 FROM json_each(q.required_jobs_json) j WHERE j.value = ?)) AS job_ok,
            EXISTS (SELECT 1 FROM map_npcs mn WHERE mn.npc_id = q.start_npc_id) AS start_npc_placed,
            p.id AS pre_id, COALESCE(p.name, 'Quest ' || p.id) AS pre_name
     FROM quests q
     LEFT JOIN quests p ON p.id = (SELECT MIN(target_id) FROM open_pre WHERE open_pre.quest_id = q.id)
     WHERE q.id IN (SELECT value FROM json_each(?)) AND q.id NOT IN (SELECT id FROM done)
     ORDER BY q.id`,
    [JSON.stringify(input.doneIds), input.jobId, input.jobId, JSON.stringify(input.questIds)],
  );
  return rows
    .map((r): QuestStartBlocker => {
      const required = r.required_level == null ? null : Number(r.required_level);
      const cap = r.max_level == null ? null : Number(r.max_level);
      return {
        questId: Number(r.id),
        needsLevel: required != null && required > input.level ? required : null,
        overLevel: cap != null && cap < input.level ? cap : null,
        onlyForJobs:
          Number(r.job_ok) || r.required_jobs_json == null
            ? null
            : (JSON.parse(r.required_jobs_json) as number[]),
        needsQuest: r.pre_id == null ? null : { id: Number(r.pre_id), name: r.pre_name ?? '' },
        ended: r.available_until != null && r.available_until < input.now,
        noStartNpc: !Number(r.start_npc_placed),
      };
    })
    .filter(
      (b) =>
        b.needsLevel != null ||
        b.overLevel != null ||
        b.onlyForJobs != null ||
        b.needsQuest != null ||
        b.ended ||
        b.noStartNpc,
    );
}

/**
 * Training spots near the character's level: mobs that pay well for their level
 * by the same standing their own page shows, grouped by their best map by grind
 * score. Never above the server's EXP level limit (see `domain/trainingSpots`).
 */
export function getTrainingSuggestions(
  sql: Sqlite,
  input: TrainingSuggestionInput,
): TrainingSuggestions {
  const { candidates, grind } = trainingCandidates(sql, input.spawnRate);
  const ranked = rankTrainingSpots(candidates, {
    level: input.level,
    above: levelsAbove(input.expLevelsAbove),
    limit: input.limit,
    grind,
  });
  return withMapNames(sql, ranked, grind);
}

/** Every rankable mob with its standing and best map; `grind` is false without grind data. */
export function trainingCandidates(
  sql: Sqlite,
  spawnRate: SpawnRateRule,
): { candidates: TrainingCandidate[]; grind: boolean } {
  const scored = scoreMobs(loadComparablePopulation(sql), 'exp-per-hp');
  const bestByMob = new Map<number, GrindScore>();
  for (const g of scoreAllRows(sql, spawnRate)) {
    const cur = bestByMob.get(g.mobId);
    if (!cur || g.score > cur.score) bestByMob.set(g.mobId, g);
  }
  const grind = bestByMob.size > 0;
  const busiest = new Map<number, number>();
  if (!grind) {
    for (const r of sql.selectObjects<{ mob_id: number; map_id: number }>(
      `SELECT mob_id, map_id FROM map_mobs WHERE count > 0 ORDER BY count DESC, map_id`,
    )) {
      if (!busiest.has(r.mob_id)) busiest.set(r.mob_id, r.map_id);
    }
  }

  const candidates: TrainingCandidate[] = [];
  for (const m of scored) {
    const percentile = bandPercentile(scored, m, 'exp-per-hp');
    if (percentile === null) continue;
    const best = bestByMob.get(m.id);
    candidates.push({
      id: m.id,
      name: m.name,
      level: m.level,
      hp: m.hp,
      exp: m.exp,
      percentile,
      best: best
        ? {
            mapId: best.mapId,
            killsPerMin: best.killsPerMin * best.spawnRateFactor,
            spawns: best.spawns,
            reachable: best.reachable,
          }
        : null,
      busiestMapId: busiest.get(m.id) ?? null,
    });
  }

  return { candidates, grind };
}

function withMapNames(
  sql: Sqlite,
  ranked: ReturnType<typeof rankTrainingSpots>,
  grind: boolean,
): TrainingSuggestions {
  const mapIds = ranked.spots.flatMap((s) => (s.mapId === null ? [] : [s.mapId]));
  const names = new Map<number, string | null>();
  if (mapIds.length > 0) {
    for (const r of sql.selectObjects<{ id: number; name: string | null }>(
      `SELECT id, name FROM maps WHERE id IN (${mapIds.map(() => '?').join(', ')})`,
      mapIds,
    )) {
      names.set(Number(r.id), r.name);
    }
  }
  return {
    minLevel: ranked.minLevel,
    maxLevel: ranked.maxLevel,
    grind,
    spots: ranked.spots.map((s) => ({
      map: s.mapId === null ? null : { id: s.mapId, name: names.get(s.mapId) ?? null },
      mobs: s.mobs.map((c) => ({
        id: c.id,
        name: c.name,
        level: c.level,
        hp: c.hp,
        exp: c.exp,
        percentile: c.percentile,
        spawns: c.best?.spawns ?? null,
        killsPerMin: c.best?.killsPerMin ?? null,
      })),
    })),
  };
}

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
