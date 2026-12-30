// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import { Sqlite } from '../sqlite';
import { bossLikeMobIds } from './mobBosses';
import { getMob, listMobs } from './mobs';
import { applyRulesFile, emptyRulesFile, type Correction } from '../content';

let sql: Sqlite;

// [mob id, flagged, map id, spawns on the map, respawn seconds, reachable]
type Spawn = [number, 0 | 1, number, number, number | null, 0 | 1];

function seed(rows: Spawn[]) {
  for (const [mob, flagged, map, spawns, respawn, reachable] of rows) {
    sql.exec(
      `INSERT OR IGNORE INTO mobs (id, name, source_path, level, hp, exp, is_boss)
       VALUES (?, ?, 'm', 50, 1000, 100, ?)`,
      [mob, `Mob ${mob}`, flagged],
    );
    if (map === 0) continue;
    sql.exec(
      `INSERT INTO map_mob_grind (map_id, mob_id, spawns, map_spawns, stops, lap_seconds,
         kills_per_min, respawn_seconds, reachable) VALUES (?, ?, ?, 10, 2, 10, 20, ?, ?)`,
      [map, mob, spawns, respawn, reachable],
    );
  }
}

beforeEach(async () => {
  sql = new Sqlite({ logTag: 'mob-bosses-test' });
  await sql.open();
});

describe('acts as boss', () => {
  it('treats a flagged mob as ordinary only when a group of it respawns like a field mob', () => {
    seed([
      [1, 1, 100000000, 3, 0, 1], // a group that refills: ordinary
      [2, 1, 100000000, 2, 0, 1], // only two on the map
      [3, 1, 100000000, 6, 300, 1], // long timer
      [4, 1, 100000000, 6, -1, 1], // never refills
      [5, 1, 100000000, 6, 0, 0], // can't walk to the map
      [6, 1, 109000000, 6, 0, 1], // event map
      [7, 1, 0, 0, null, 0], // no spawn data: scripted
      [8, 1, 100000000, 6, null, 1], // library without respawn timers
      [9, 0, 100000000, 1, 600, 1], // never flagged
    ]);
    expect([...bossLikeMobIds(sql)].sort()).toEqual([2, 3, 4, 5, 6, 7, 8]);
    expect(getMob(sql, 1)).toMatchObject({ isBoss: true, actsAsBoss: false });
    expect(getMob(sql, 2)).toMatchObject({ isBoss: true, actsAsBoss: true });
  });

  it('drives the mobs list boss filter, so saved filters keep their meaning', () => {
    seed([
      [1, 1, 100000000, 3, 0, 1],
      [2, 1, 100000000, 2, 0, 1],
      [9, 0, 100000000, 4, 0, 1],
    ]);
    const ids = (min: number) =>
      listMobs(sql, {
        filters: { boss: { kind: 'range', min, max: min } },
        orderBy: 'id',
      }).rows.map((m) => m.id);
    expect(ids(1)).toEqual([2]);
    expect(ids(0)).toEqual([1, 9]);
  });

  it('lets an author’s correction of the flag beat the rule, either way', () => {
    seed([
      [1, 1, 100000000, 3, 0, 1], // the rule calls it ordinary
      [2, 1, 100000000, 2, 0, 1], // the rule calls it a boss
      [9, 0, 100000000, 4, 0, 1],
    ]);
    const fix = (id: number, from: number, to: number): Correction => ({
      id: `c${id}`,
      kind: 'value',
      type: 'mob',
      entity: { id, name: `Mob ${id}` },
      field: 'boss',
      from,
      to,
    });
    applyRulesFile(sql, {
      ...emptyRulesFile(),
      corrections: [fix(1, 1, 1), fix(2, 1, 0), fix(9, 0, 1)],
    });
    expect([...bossLikeMobIds(sql)].sort()).toEqual([1, 9]);
    expect(getMob(sql, 2)).toMatchObject({ isBoss: false, actsAsBoss: false });
    applyRulesFile(sql, null);
    expect([...bossLikeMobIds(sql)].sort()).toEqual([2]);
  });
});
