// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import { Sqlite } from '../sqlite';
import { DbApi } from './index';
import type { MapMobGrindRecord } from '../types';
import { emptyRulesFile } from '../content';

function row(
  mapId: number,
  mobId: number,
  over: Partial<MapMobGrindRecord> = {},
): MapMobGrindRecord {
  return {
    mapId,
    mobId,
    spawns: 10,
    mapSpawns: 10,
    stops: 4,
    lapSeconds: 20,
    killsPerMin: 20,
    respawnSeconds: 0,
    reachable: true,
    ...over,
  };
}

describe('grind score queries', () => {
  let db: DbApi;
  let sql: Sqlite;

  beforeEach(async () => {
    sql = new Sqlite({ logTag: 'grind-test' });
    db = new DbApi(sql);
    await db.open();
    sql.transaction(() => {
      for (const [id, boss] of [
        [1, 0],
        [2, 0],
        [3, 1],
      ]) {
        sql.exec('INSERT INTO mobs (id, name, is_boss, source_path) VALUES (?, ?, ?, ?)', [
          id,
          `Mob ${id}`,
          boss,
          '',
        ]);
      }
      for (const [id, rate] of [
        [100, 1],
        [200, 2],
        [300, null],
      ]) {
        sql.exec('INSERT INTO maps (id, source_path, mob_rate) VALUES (?, ?, ?)', [id, '', rate]);
      }
    });
    await db.replaceMapMobGrind([
      // Mob 1: pure on 100; shares 200 with mob 2.
      row(100, 1),
      row(200, 1, { spawns: 5, mapSpawns: 20 }),
      // Mob 2: its own best map is 200, so 200 counts as a shared best for mob 1 there.
      row(200, 2, { spawns: 15, mapSpawns: 20 }),
      row(300, 2, { spawns: 2, mapSpawns: 10, reachable: false }),
      // A boss's best map doesn't count as shared.
      row(300, 3, { spawns: 8, mapSpawns: 10 }),
    ]);
  });

  it('rates a mob’s maps against its best one, best first', async () => {
    const scores = await db.getMobGrindScores(1);
    expect(scores.map((s) => [s.mapId, s.rating, s.best])).toEqual([
      [100, 100, true],
      [200, 25, false],
    ]);
    expect(scores[1]).toMatchObject({ share: 0.25, sharedBest: 1, mobRate: 2, spawnRateFactor: 1 });
  });

  it('applies the server spawn-rate rule', async () => {
    const scores = await db.getMobGrindScores(1, 'linear');
    expect(scores.find((s) => s.mapId === 200)?.rating).toBe(50);
  });

  it('does not count a mob’s own best map as shared', async () => {
    const [best] = await db.getMobGrindScores(2);
    expect(best).toMatchObject({ mapId: 200, sharedBest: 0, best: true });
  });

  it('marks unreachable maps and scores them down', async () => {
    const scores = await db.getMobGrindScores(2);
    expect(scores[1]).toMatchObject({ mapId: 300, reachable: false });
    expect(scores[1]!.rating).toBeLessThan(5);
  });

  it('rates every mob on a map against that mob’s best map elsewhere', async () => {
    const scores = await db.getMapGrindScores(200);
    expect(scores.map((s) => [s.mobId, s.rating, s.best])).toEqual([
      [2, 100, true],
      [1, 25, false],
    ]);
  });

  it("judges another mob's best map by the score, not by spawns alone", async () => {
    sql.exec(
      'INSERT INTO mobs (id, name, is_boss, source_path) VALUES (4, ?, 0, ?), (5, ?, 0, ?)',
      ['Mob 4', '', 'Mob 5', ''],
    );
    sql.exec('INSERT INTO maps (id, source_path) VALUES (400, ?), (500, ?)', ['', '']);
    await db.replaceMapMobGrind([
      // Mob 4 is pure on 400, but 400 can't be walked to, so its best map is 500.
      row(400, 4, { reachable: false }),
      row(500, 4, { spawns: 5, mapSpawns: 10 }),
      row(500, 5, { spawns: 5, mapSpawns: 10 }),
      row(100, 5, { spawns: 1, mapSpawns: 10 }),
    ]);
    const onMap = await db.getMapGrindScores(500);
    expect(onMap.find((s) => s.mobId === 5)?.sharedBest).toBe(1);
  });

  it('lists maps where a mob only comes out of another spawn', async () => {
    sql.exec('INSERT INTO map_mobs (map_id, mob_id, count) VALUES (100, 1, 10)');
    const maps = await db.getMobMaps(1);
    expect(maps.map((m) => [m.id, m.spawnCount])).toEqual([
      [100, 10],
      [200, 5],
    ]);
    const mobs = await db.getMapMobs(200);
    expect(mobs.map((m) => [m.mobId, m.count])).toEqual([
      [1, 5],
      [2, 15],
    ]);
  });

  it('replaces every row on re-extraction', async () => {
    await db.replaceMapMobGrind([row(100, 2)]);
    expect(await db.getMobGrindScores(1)).toEqual([]);
  });

  it('leaves hidden maps and mobs out of grind scores', async () => {
    await db.applyContentRules(
      JSON.stringify({
        ...emptyRulesFile(),
        choices: [
          { type: 'map', id: 200, name: 'Map 200', decision: 'hide' },
          { type: 'mob', id: 2, name: 'Mob 2', decision: 'hide' },
        ],
      }),
    );
    expect((await db.getMobGrindScores(1)).map((s) => s.mapId)).toEqual([100]);
    expect(await db.getMapGrindScores(300)).toEqual(
      expect.not.arrayContaining([expect.objectContaining({ mobId: 2 })]),
    );
    await db.setShowHiddenContent(true);
    expect((await db.getMobGrindScores(1)).map((s) => s.mapId).sort()).toEqual([100, 200]);
  });

  it('keeps scoring when an author adds a mob to a map with no spawn points', async () => {
    const before = await db.getMobGrindScores(1);
    const report = await db.applyContentRules(
      JSON.stringify({
        ...emptyRulesFile(),
        corrections: [
          {
            id: 'c1',
            kind: 'link',
            link: 'mobMap',
            op: 'add',
            from: { id: 1, name: 'Mob 1' },
            to: { id: 300, name: 'Map 300' },
          },
        ],
      }),
    );
    expect(report.corrections).toEqual([{ id: 'c1', status: 'applied' }]);
    expect(await db.getMobGrindScores(1)).toEqual(before);
    expect((await db.getMobMaps(1)).map((m) => m.id)).toContain(300);
  });
});
