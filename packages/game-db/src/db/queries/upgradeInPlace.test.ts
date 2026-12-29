// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { Sqlite } from '../sqlite';
import { DbApi } from './index';
import { gameDataPreMigrateReset } from './meta';
import { evaluateDataState } from '../dataVersion';
import type { MobRecord } from '../types';

function mob(id: number): MobRecord {
  return {
    id,
    name: `Mob ${id}`,
    level: 20,
    hp: 1000,
    mp: 0,
    exp: 80 + id,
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
  };
}

const open = async (tag: string) => {
  const sql = new Sqlite({ logTag: tag, resetBeforeMigrate: gameDataPreMigrateReset });
  const db = new DbApi(sql);
  await db.open();
  return { sql, db };
};

describe('a revision-22 library', () => {
  it('upgrades in place instead of being wiped', async () => {
    // Build a library as revision 22 left it: no mob_summons or grind tables yet.
    const old = await open('rev22-build');
    const mobs = Array.from({ length: 30 }, (_, i) => mob(i + 1));
    await old.db.upsertMobs(mobs);
    await old.db.replaceMapLife({
      npcs: [],
      mobs: mobs.map((m) => ({ mapId: 100_000_000, mobId: m.id, count: 1 })),
      portals: [],
      mobSpawns: [],
    });
    old.sql.exec('DROP TABLE mob_summons');
    old.sql.exec('DROP TABLE map_mob_grind');
    old.sql.exec('DELETE FROM _migrations WHERE version >= 40');
    old.sql.exec("INSERT OR REPLACE INTO app_meta (key, value) VALUES ('data_revision', '22')");
    const bytes = await old.db.exportBytes();

    const { db } = await open('rev22-reopen');
    await db.importBytes(bytes);
    const status = await db.status();
    expect(status.pendingRebuild).toBe(false);
    expect(status.dataRevision).toBe(22);
    expect(evaluateDataState(status.dataRevision)).toBe('update-recommended');
    expect((await db.getMob(1))?.name).toBe('Mob 1');

    // Features that need the newer data degrade to "nothing yet" rather than failing.
    expect(await db.getMobSpawnedBy(1)).toEqual([]);
    expect(await db.getMobSpawns(1)).toEqual([]);
    expect(await db.getMobGrindScores(1)).toEqual([]);
    expect((await db.getMobComparison(1, 'exp'))?.comparedCount).toBe(29);
  });
});
