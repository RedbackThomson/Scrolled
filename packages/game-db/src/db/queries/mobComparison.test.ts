// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import { Sqlite } from '../sqlite';
import { DbApi } from './index';
import type { MobRecord } from '../types';
import { emptyRulesFile } from '../content';

function makeMob(id: number, overrides: Partial<MobRecord> = {}): MobRecord {
  return {
    id,
    name: `Mob ${id}`,
    level: 20,
    hp: 1000,
    mp: 0,
    exp: 100,
    isBoss: false,
    elementAttack: null,
    elementDefensesJson: null,
    magicDefense: null,
    physicalDefense: null,
    avoidability: null,
    accuracy: null,
    iconPath: null,
    iconData: null,
    sourcePath: `Mob.wz/${id}.img`,
    ...overrides,
  };
}

describe('mob summons and comparison', () => {
  let db: DbApi;

  beforeEach(async () => {
    db = new DbApi(new Sqlite({ logTag: 'mob-comparison-test' }));
    await db.open();
    // 30 map mobs with EXP 80–109, a boss on the map, and a mob it summons.
    const field = Array.from({ length: 30 }, (_, i) => makeMob(i + 1, { exp: 80 + i }));
    await db.upsertMobs([
      ...field,
      makeMob(100, { name: 'Summoner', isBoss: true, level: 22 }),
      makeMob(101, { name: 'Minion', exp: 150 }),
      makeMob(102, { name: 'Hidden' }),
    ]);
    await db.replaceMapLife({
      npcs: [],
      mobs: [...field, makeMob(100)].map((m) => ({ mapId: 100_000_000, mobId: m.id, count: 1 })),
      portals: [],
      mobSpawns: [],
    });
    await db.replaceMobSummons([
      { parentId: 100, childId: 101, kind: 'summon', count: 1 },
      { parentId: 100, childId: 101, kind: 'revive', count: 1 },
    ]);
  });

  it('lists the mobs that spawn a mob', async () => {
    expect(await db.getMobSpawnedBy(101)).toEqual([
      { mobId: 100, name: 'Summoner', level: 22, kind: 'revive' },
      { mobId: 100, name: 'Summoner', level: 22, kind: 'summon' },
    ]);
    expect(await db.getMobSpawnedBy(1)).toEqual([]);
  });

  it('lists the mobs a mob creates, revives first, with counts', async () => {
    await db.replaceMobSummons([
      { parentId: 100, childId: 101, kind: 'summon', count: 1 },
      { parentId: 100, childId: 102, kind: 'revive', count: 6 },
    ]);
    expect(await db.getMobSpawns(100)).toEqual([
      { mobId: 102, name: 'Hidden', level: 20, kind: 'revive', count: 6 },
      { mobId: 101, name: 'Minion', level: 20, kind: 'summon', count: 1 },
    ]);
    expect(await db.getMobSpawns(1)).toEqual([]);
  });

  it('replaces a parent mob’s summons', async () => {
    await db.replaceMobSummons([{ parentId: 100, childId: 102, kind: 'summon', count: 1 }]);
    expect(await db.getMobSpawnedBy(101)).toEqual([]);
    expect((await db.getMobSpawnedBy(102)).map((s) => s.mobId)).toEqual([100]);
  });

  it('compares a summoned mob with the map mobs near its level', async () => {
    const c = await db.getMobComparison(101, 'exp');
    expect(c).not.toBeNull();
    expect(c!.population.map((m) => m.id)).toEqual([
      ...Array.from({ length: 30 }, (_, i) => i + 1),
      101,
    ]);
    expect(c!.band).toEqual({ lo: 20, hi: 24 });
    expect(c!.comparedCount).toBe(30);
    expect(c!.percentile).toBe(100);
    expect(c!.verdict).toBe('much-better');
  });

  it('does not count a monster book map as a spawn', async () => {
    await db.replaceMobBookMaps([{ mobId: 102, mapId: 100_000_000 }]);
    expect(await db.getMobComparison(102, 'exp-per-hp')).toBeNull();
  });

  it('leaves mobs a rules file hides out of the comparison and spawn list', async () => {
    await db.applyContentRules(
      JSON.stringify({
        ...emptyRulesFile(),
        choices: [
          { type: 'mob', id: 5, name: 'Mob 5', decision: 'hide' },
          { type: 'mob', id: 100, name: 'Summoner', decision: 'hide' },
        ],
      }),
    );
    const c = await db.getMobComparison(1, 'exp');
    expect(c!.population.map((m) => m.id)).not.toContain(5);
    expect(await db.getMobSpawnedBy(101)).toEqual([]);
  });

  it('returns null for bosses and unreachable mobs', async () => {
    expect(await db.getMobComparison(100, 'exp-per-hp')).toBeNull();
    expect(await db.getMobComparison(102, 'exp-per-hp')).toBeNull();
  });
});
