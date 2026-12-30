// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import { Sqlite } from '../sqlite';
import {
  getQuestStartBlockers,
  getQuestSuggestions,
  getStartableQuestIds,
  getTrainingSuggestions,
  listWorldMapAreas,
} from './suggestions';
import { applyFilters, MAP_FILTER } from './shared/filters';

let sql: Sqlite;

beforeEach(async () => {
  sql = new Sqlite({ logTag: 'suggestions-test' });
  await sql.open();
  sql.exec(`
    INSERT INTO npcs (id, name, source_path) VALUES (1, 'Placed', 'n'), (2, 'Nowhere', 'n');
    INSERT INTO map_npcs (map_id, npc_id) VALUES (100, 1);
    INSERT INTO quests (id, name, source_path, start_npc_id, required_level, reward_exp, required_jobs_json, available_until, max_level) VALUES
      (1, 'Plain', 's', 1, 30, 500, NULL, NULL, NULL),
      (2, 'Thief only', 's', 1, 30, 900, '[400,410]', NULL, NULL),
      (3, 'Warrior only', 's', 1, 30, 9000, '[100]', NULL, NULL),
      (4, 'Second step', 's', 1, 32, 100, NULL, NULL, NULL),
      (5, 'Locked', 's', 1, 32, 100, NULL, NULL, NULL),
      (6, 'Unplaced NPC', 's', 2, 30, 100, NULL, NULL, NULL),
      (7, 'Ended', 's', 1, 30, 100, NULL, '2009-01-01T00:00', NULL),
      (8, 'Too low', 's', 1, 10, 100, NULL, NULL, NULL),
      (9, 'Over the cap', 's', 1, 30, 100, NULL, NULL, 31),
      (10, 'Finished', 's', 1, 30, 100, NULL, NULL, NULL);
    INSERT INTO quest_requirements (quest_id, kind, target_id, amount) VALUES
      (4, 'questPre', 10, 2), (5, 'questPre', 1, 2);
  `);
});

const input = {
  level: 34,
  minLevel: 25,
  jobId: 400,
  doneIds: [10],
  now: '2026-12-29T12:00',
  limit: 10,
};

describe('quest suggestions', () => {
  it('offers ready quests for the class, the next chain step first, then by EXP', () => {
    const got = getQuestSuggestions(sql, input);
    expect(got.quests.map((q) => q.name)).toEqual(['Second step', 'Thief only', 'Plain']);
    expect(got.quests[0]!.nextInChain).toBe(true);
    expect(got.lockedCount).toBe(1);
  });

  it('leaves out quests nobody can start and says why', () => {
    expect(getQuestSuggestions(sql, input).leftOut).toEqual([
      { id: 7, name: 'Ended', reason: 'ended' },
      { id: 6, name: 'Unplaced NPC', reason: 'noStartNpc' },
    ]);
  });

  it('answers "can start now" for any quests by the same rules, below the level window too', () => {
    expect(
      getStartableQuestIds(sql, { ...input, questIds: [1, 3, 4, 5, 6, 7, 8, 10] }).sort(),
    ).toEqual([1, 4, 8]);
  });

  it('says why each quest that is not startable is blocked', () => {
    const questIds = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const blockers = getQuestStartBlockers(sql, { ...input, level: 31, questIds });
    const byId = new Map(blockers.map((b) => [b.questId, b]));
    expect([...byId.keys()]).toEqual([3, 4, 5, 6, 7]);
    expect(byId.get(3)!.onlyForJobs).toEqual([100]);
    expect(byId.get(4)!.needsLevel).toBe(32);
    expect(byId.get(5)!.needsQuest).toEqual({ id: 1, name: 'Plain' });
    expect(byId.get(6)!.noStartNpc).toBe(true);
    expect(byId.get(7)!.ended).toBe(true);
    const startable = getStartableQuestIds(sql, { ...input, level: 31, questIds });
    expect(startable.every((id) => !byId.has(id))).toBe(true);
  });

  it('ignores class requirements when the character has no class', () => {
    const names = getQuestSuggestions(sql, { ...input, jobId: null }).quests.map((q) => q.name);
    expect(names).toContain('Warrior only');
  });
});

describe('training suggestions', () => {
  // [id, name, level, hp, exp, flagged boss, best map, kills/min, respawn seconds]
  type Row = [number, string, number, number, number, 0 | 1, number, number, number];
  const ROWS: Row[] = [
    [1, 'Dense', 30, 100, 50, 0, 200, 30, 0],
    [2, 'Partner', 31, 100, 45, 0, 200, 28, 0],
    [3, 'Sparse', 30, 100, 60, 0, 201, 2, 0],
    [4, 'Too high', 36, 100, 80, 0, 202, 30, 0],
    [5, 'Field boss', 32, 100, 55, 1, 203, 30, 0],
    [6, 'Real boss', 33, 100, 70, 1, 204, 30, -1],
    [7, 'Plain', 29, 100, 30, 0, 205, 25, 0],
  ];

  function seed(withGrind: boolean) {
    for (const [id, name, level, hp, exp, boss, map, kpm, respawn] of ROWS) {
      sql.exec(`INSERT OR IGNORE INTO maps (id, name, source_path) VALUES (?, ?, 'm')`, [
        map,
        `Map ${map}`,
      ]);
      sql.exec(
        `INSERT INTO mobs (id, name, source_path, level, hp, exp, is_boss) VALUES (?, ?, 'm', ?, ?, ?, ?)`,
        [id, name, level, hp, exp, boss],
      );
      sql.exec(`INSERT INTO map_mobs (map_id, mob_id, count) VALUES (?, ?, 4)`, [map, id]);
      if (withGrind) {
        sql.exec(
          `INSERT INTO map_mob_grind (map_id, mob_id, spawns, map_spawns, stops, lap_seconds,
             kills_per_min, respawn_seconds, reachable) VALUES (?, ?, 4, 4, 2, 10, ?, ?, 1)`,
          [map, id, kpm, respawn],
        );
      }
    }
  }
  const input = { level: 30, expLevelsAbove: 5, spawnRate: 'ignore', limit: 3 } as const;
  const names = (r: ReturnType<typeof getTrainingSuggestions>) =>
    r.spots.map((s) => [s.map?.name, s.mobs.map((m) => m.name)]);

  it('ranks by standing for level, groups a shared best map, and drops sparse, too-high and boss-like mobs', () => {
    seed(true);
    const got = getTrainingSuggestions(sql, input);
    expect(names(got)).toEqual([
      ['Map 203', ['Field boss']],
      ['Map 200', ['Dense', 'Partner']],
      ['Map 205', ['Plain']],
    ]);
    expect(got.spots[1]!.mobs[0]).toMatchObject({ spawns: 4, killsPerMin: 30 });
    expect(got).toMatchObject({ minLevel: 25, maxLevel: 35, grind: true });
  });

  it('looks further below the player before running out of spots', () => {
    seed(true);
    const got = getTrainingSuggestions(sql, { ...input, level: 40 });
    expect(got.minLevel).toBe(30);
    expect(got.spots.map((s) => s.mobs[0]!.name)).toEqual(['Too high', 'Field boss', 'Dense']);
  });

  it('without grind data, uses each mob’s busiest map and skips the density check', () => {
    seed(false);
    const got = getTrainingSuggestions(sql, input);
    expect(got.grind).toBe(false);
    // Without respawn data every flagged mob stays a boss.
    expect(names(got)).toEqual([
      ['Map 201', ['Sparse']],
      ['Map 200', ['Dense', 'Partner']],
      ['Map 205', ['Plain']],
    ]);
  });
});

describe('world map areas', () => {
  beforeEach(() => {
    sql.exec(`
      INSERT INTO maps (id, name, source_path) VALUES (1, 'Town', 'm'), (2, 'Field', 'm'), (3, 'Cave', 'm');
      INSERT INTO world_maps (id, parent_id, origin_x, origin_y, source_path) VALUES
        ('Root', NULL, 0, 0, 'w'), ('Region', 'Root', 0, 0, 'w');
      INSERT INTO world_map_markers (id, world_map_id, marker_index, type) VALUES
        ('Root/0', 'Root', 0, 3), ('Region/0', 'Region', 0, 1);
      INSERT INTO world_map_marker_maps (marker_id, map_id, map_index) VALUES
        ('Root/0', 1, 0), ('Root/0', 2, 1), ('Region/0', 3, 0);
    `);
  });

  it('lists the overview map’s places, named after their first map', () => {
    expect(listWorldMapAreas(sql)).toEqual([{ id: 'Root/0', name: 'Town', mapCount: 2 }]);
  });

  it('filters the maps list to one area', () => {
    const where: string[] = [];
    const params: (string | number)[] = [];
    applyFilters(MAP_FILTER, { area: { kind: 'enum', values: ['Root/0'] } }, where, params);
    const ids = sql
      .selectObjects<{
        id: number;
      }>(`SELECT id FROM maps WHERE ${where.join(' AND ')} ORDER BY id`, params)
      .map((r) => r.id);
    expect(ids).toEqual([1, 2]);
  });

  it('is empty without a world map', async () => {
    const bare = new Sqlite({ logTag: 'suggestions-bare' });
    await bare.open();
    expect(listWorldMapAreas(bare)).toEqual([]);
  });
});
