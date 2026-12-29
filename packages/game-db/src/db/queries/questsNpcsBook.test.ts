// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import { Sqlite } from '../sqlite';
import { MIGRATIONS } from '../migrations';
import { DbApi } from './index';
import type { NpcRecord, QuestRecord } from '../types';

function makeQuest(id: number, overrides: Partial<QuestRecord> = {}): QuestRecord {
  return {
    id,
    name: `Quest ${id}`,
    parent: null,
    description: null,
    startNpcId: null,
    endNpcId: null,
    requiredLevel: null,
    maxLevel: null,
    requiredJobs: null,
    repeatWait: null,
    availableFrom: null,
    availableUntil: null,
    rewardExp: null,
    rewardMeso: null,
    rewardFame: null,
    sourcePath: `Quest.wz/Check.img/${id}`,
    ...overrides,
  };
}

function makeNpc(id: number, name: string, placeholderName = false): NpcRecord {
  return {
    id,
    name,
    description: null,
    iconPath: null,
    iconData: null,
    sourcePath: `Npc.wz/${id}.img`,
    placeholderName,
  };
}

describe('quest jobs, dates and max level', () => {
  let db: DbApi;

  beforeEach(async () => {
    db = new DbApi(new Sqlite({ logTag: 'quest-extras-test' }));
    await db.open();
    await db.upsertQuests([
      makeQuest(1, {
        requiredJobs: [400, 410, 411],
        maxLevel: 70,
        repeatWait: 0,
        availableFrom: '2007-01-01T00:00',
        availableUntil: '2009-01-01T00:30',
      }),
      makeQuest(2, { requiredJobs: [100] }),
      makeQuest(3),
    ]);
  });

  it('round-trips the new fields', async () => {
    expect(await db.getQuest(1)).toMatchObject({
      requiredJobs: [400, 410, 411],
      maxLevel: 70,
      repeatWait: 0,
      availableFrom: '2007-01-01T00:00',
      availableUntil: '2009-01-01T00:30',
    });
    expect((await db.getQuest(3))?.requiredJobs).toBeNull();
  });

  it('filters the quest list by any listed job', async () => {
    const page = await db.listQuests({
      filters: { requiredJobs: { kind: 'enum', values: ['410', '100'] } },
    });
    expect(page.rows.map((q) => q.id).sort()).toEqual([1, 2]);
    const counts = await db.countMatchingMany('quest', [
      { requiredJobs: { kind: 'enum', values: ['411'] } },
      { requiredJobs: { kind: 'enum', values: ['999'] } },
    ]);
    expect(counts).toEqual([1, 0]);
  });

  it('treats a zero repeat wait as repeatable', async () => {
    const page = await db.listQuests({
      filters: { repeatable: { kind: 'range', min: 1, max: 1 } },
    });
    expect(page.rows.map((q) => q.id)).toEqual([1]);
  });
});

describe('reconcilePlaceholderNpcs', () => {
  let sql: Sqlite;
  let db: DbApi;

  beforeEach(async () => {
    sql = new Sqlite({ logTag: 'npc-placeholder-test' });
    db = new DbApi(sql);
    await db.open();
  });

  it('keeps referenced unnamed NPCs, drops the rest and adds missing ones', async () => {
    await db.upsertNpcs([makeNpc(1, 'Cody'), makeNpc(2, 'NPC 2', true), makeNpc(3, 'NPC 3', true)]);
    sql.exec('INSERT INTO map_npcs (map_id, npc_id, x, y) VALUES (100, 2, 0, 0)');
    sql.exec('INSERT INTO map_npcs (map_id, npc_id, x, y) VALUES (100, 1300002, 0, 0)');
    await db.upsertQuests([makeQuest(10, { startNpcId: 1300005, endNpcId: 1 })]);

    expect(await db.reconcilePlaceholderNpcs()).toBe(3);

    expect(await db.getNpc(2)).toMatchObject({ name: 'NPC 2', placeholderName: true });
    expect(await db.getNpc(3)).toBeNull();
    expect(await db.getNpc(1300002)).toMatchObject({
      name: 'NPC 1300002',
      placeholderName: true,
    });
    expect(await db.getNpc(1300005)).toMatchObject({ placeholderName: true });
    expect(await db.getNpc(1)).toMatchObject({ name: 'Cody', placeholderName: false });
  });

  it('adds nothing while the library has no named NPCs', async () => {
    sql.exec('INSERT INTO map_npcs (map_id, npc_id, x, y) VALUES (100, 7, 0, 0)');
    expect(await db.reconcilePlaceholderNpcs()).toBe(0);
    expect(await db.getNpc(7)).toBeNull();
  });
});

describe('monster book maps', () => {
  let sql: Sqlite;
  let db: DbApi;

  beforeEach(async () => {
    sql = new Sqlite({ logTag: 'book-maps-test' });
    db = new DbApi(sql);
    await db.open();
    sql.exec(
      `INSERT INTO maps (id, name, street_name, source_path) VALUES (100, 'Field', 'Road', '')`,
    );
    sql.exec(`INSERT INTO mobs (id, name, level, source_path) VALUES (5, 'Snail', 1, '')`);
  });

  it('stores book maps apart from spawns and reads them from both sides', async () => {
    await db.replaceMobBookMaps([
      { mobId: 5, mapId: 100 },
      { mobId: 5, mapId: 999 },
    ]);
    expect(await db.getMobBookMaps(5)).toEqual([
      { mapId: 999, name: null, streetName: null },
      { mapId: 100, name: 'Field', streetName: 'Road' },
    ]);
    expect(await db.getMapBookMobs(100)).toEqual([{ mobId: 5, name: 'Snail', level: 1 }]);
    expect(await db.getMobMaps(5)).toEqual([]);
  });

  it('replaces a mob’s previous list', async () => {
    await db.replaceMobBookMaps([{ mobId: 5, mapId: 100 }]);
    await db.replaceMobBookMaps([{ mobId: 5, mapId: 200 }]);
    expect((await db.getMobBookMaps(5)).map((b) => b.mapId)).toEqual([200]);
  });
});

describe('migration 39', () => {
  it('applies to tables that already hold rows', async () => {
    const before = MIGRATIONS.filter((m) => m.version < 39);
    const sql = new Sqlite({ logTag: 'migration-39-test', migrations: before });
    await sql.open();
    sql.exec(`INSERT INTO quests (id, name, required_job, source_path) VALUES (1, 'Old', 8, '')`);
    sql.exec(`INSERT INTO npcs (id, name, source_path) VALUES (1, 'Cody', '')`);

    sql.exec(MIGRATIONS.find((m) => m.version === 39)!.sql);

    const db = new DbApi(sql);
    expect(await db.getQuest(1)).toMatchObject({ requiredJobs: null, maxLevel: null });
    expect(await db.getNpc(1)).toMatchObject({ placeholderName: false });
  });
});
