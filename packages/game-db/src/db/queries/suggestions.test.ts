// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import { Sqlite } from '../sqlite';
import {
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

  it('ignores class requirements when the character has no class', () => {
    const names = getQuestSuggestions(sql, { ...input, jobId: null }).quests.map((q) => q.name);
    expect(names).toContain('Warrior only');
  });
});

describe('training suggestions', () => {
  it('ranks non-boss mobs with a known spawn point by EXP per HP', () => {
    sql.exec(`
      INSERT INTO maps (id, name, source_path) VALUES (100, 'Field', 'm');
      INSERT INTO mobs (id, name, source_path, level, hp, exp, is_boss) VALUES
        (1, 'Steady', 'm', 34, 1000, 100, 0),
        (2, 'Juicy', 'm', 35, 100, 50, 0),
        (3, 'Boss', 'm', 34, 10, 1000, 1),
        (4, 'Book only', 'm', 34, 10, 1000, 0),
        (5, 'Far', 'm', 60, 10, 1000, 0);
      INSERT INTO map_mobs (map_id, mob_id, count) VALUES
        (100, 1, 4), (100, 2, 2), (100, 3, 1), (100, 4, NULL), (100, 5, 3);
    `);
    const got = getTrainingSuggestions(sql, { minLevel: 29, maxLevel: 39, limit: 5 });
    expect(got.map((m) => m.name)).toEqual(['Juicy', 'Steady']);
    expect(got[0]!.maps).toEqual([{ id: 100, name: 'Field' }]);
  });

  function addMobs(mobs: [id: number, name: string, level: number, hp: number, exp: number][]) {
    sql.exec(`INSERT OR IGNORE INTO maps (id, name, source_path) VALUES (100, 'Field', 'm')`);
    for (const [id, name, level, hp, exp] of mobs) {
      sql.exec(
        `INSERT INTO mobs (id, name, source_path, level, hp, exp, is_boss) VALUES (?, ?, 'm', ?, ?, ?, 0)`,
        [id, name, level, hp, exp],
      );
      sql.exec(`INSERT INTO map_mobs (map_id, mob_id, count) VALUES (100, ?, 1)`, [id]);
    }
  }
  const ordinary = (n: number, level: number) =>
    Array.from({ length: n }, (_, i): [number, string, number, number, number] => [
      10 + i,
      `Ordinary ${i}`,
      level + (i % 3),
      1000,
      100 + i,
    ]);

  it('leaves out mobs that give far more EXP per HP than others near their level', () => {
    addMobs([...ordinary(8, 33), [1, 'Event toy', 34, 10, 10], [2, 'Generous', 34, 200, 100]]);
    const names = getTrainingSuggestions(sql, { minLevel: 29, maxLevel: 39, limit: 3 }).map(
      (m) => m.name,
    );
    expect(names).toEqual(['Generous', 'Ordinary 7', 'Ordinary 6']);
  });

  it('keeps every mob when too few others sit near its level', () => {
    addMobs([...ordinary(6, 33), [1, 'Event toy', 34, 10, 10]]);
    const names = getTrainingSuggestions(sql, { minLevel: 29, maxLevel: 39, limit: 1 }).map(
      (m) => m.name,
    );
    expect(names).toEqual(['Event toy']);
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
