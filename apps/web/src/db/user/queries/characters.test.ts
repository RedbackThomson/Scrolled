// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import { Sqlite, type Row } from '@scrolled/game-db/db/sqlite';
import {
  SyncEngine,
  createMockSyncProvider,
  createMockSyncServer,
  type SyncBackend,
  type TaggedRow,
} from '@scrolled/sync-core';
import { USER_MIGRATIONS } from '../migrations';
import { MAX_CHARACTERS } from '../characterLimits';
import {
  createCharacter,
  deleteCharacter,
  listCharacters,
  touchCharacter,
  updateCharacter,
} from './characters';
import { markQuestsDone } from './characterQuests';
import { createCollection, listCollections } from './collections';
import { createPinnedSearch, listPinnedSearches } from './pinnedSearches';
import { getUserSetting, setUserSetting } from './userSettings';
import {
  applyRemoteRows,
  bootstrapSyncAccount,
  drainOutbox,
  getSyncMeta,
  markOutboxSynced,
  pendingCount,
  rekeyLocal,
  replaceAllFromSnapshot,
  setCursor,
} from './sync';

async function openAt(version: number): Promise<Sqlite> {
  const db = new Sqlite({
    logTag: 'characters-test',
    migrations: USER_MIGRATIONS.filter((m) => m.version <= version),
  });
  await db.open();
  return db;
}

describe('characters migration', () => {
  it('lands on a user DB that already holds data and keeps all of it', async () => {
    const db = await openAt(12);
    createCollection(db, { name: 'Bosses' });
    createPinnedSearch(db, { name: 'Claws', entity: 'weapon', params: { f_equipType: 'claw' } });
    setUserSetting(db, 'home.layout', '{"entries":[{"id":"regions","visible":false}]}');
    const outboxBefore = pendingCount(db);

    db.exec(USER_MIGRATIONS.find((m) => m.version === 13)!.sql);

    expect(listCollections(db).map((c) => c.name)).toEqual(
      expect.arrayContaining(['Favourites', 'Bosses']),
    );
    expect(listPinnedSearches(db).map((s) => s.name)).toEqual(['Claws']);
    expect(getUserSetting(db, 'home.layout')?.value).toContain('regions');
    expect(pendingCount(db)).toBe(outboxBefore);
    expect(listCharacters(db)).toEqual([]);
    expect(createCharacter(db, { name: 'Pebble', jobId: 400, level: 34 }).level).toBe(34);
  });
});

describe('characters', () => {
  let db: Sqlite;
  beforeEach(async () => {
    db = await openAt(Infinity);
  });

  it('lists the most recently used first', () => {
    const a = createCharacter(db, { name: 'Shadeleaf', jobId: 412, level: 110 });
    createCharacter(db, { name: 'Pebble', jobId: 400, level: 34 });
    expect(listCharacters(db).map((c) => c.name)).toEqual(['Pebble', 'Shadeleaf']);
    db.exec('UPDATE characters SET last_used_at = last_used_at - 10');
    touchCharacter(db, a.id);
    expect(listCharacters(db)[0]!.name).toBe('Shadeleaf');
  });

  it('keeps stats optional and clamps the level', () => {
    const c = createCharacter(db, { name: 'Ember', level: 0, stats: { int: 420 } });
    expect(c.level).toBe(1);
    expect(c.jobId).toBeNull();
    expect(c.stats).toEqual({ str: null, dex: null, int: 420, luk: null });
    const edited = updateCharacter(db, c.id, { level: 72, stats: { int: null, dex: 25 } });
    expect(edited.level).toBe(72);
    expect(edited.stats).toEqual({ str: null, dex: 25, int: null, luk: null });
  });

  it('rejects duplicate names and an empty name', () => {
    createCharacter(db, { name: 'Pebble', level: 1 });
    expect(() => createCharacter(db, { name: 'Pebble', level: 2 })).toThrow(/UNIQUE/);
    expect(() => createCharacter(db, { name: '  ', level: 2 })).toThrow(/required/);
  });

  it('stops at the cap with a message a person can act on', () => {
    for (let i = 0; i < MAX_CHARACTERS; i++) createCharacter(db, { name: `C${i}`, level: 1 });
    expect(() => createCharacter(db, { name: 'One more', level: 1 })).toThrow(/up to 100/);
    expect(listCharacters(db)).toHaveLength(MAX_CHARACTERS);
  });

  it('queues each change for sync and a tombstone on delete', () => {
    db.exec('DELETE FROM sync_outbox');
    const c = createCharacter(db, { name: 'Pebble', jobId: 400, level: 34 });
    updateCharacter(db, c.id, { level: 35 });
    deleteCharacter(db, c.id);
    const queued = db
      .selectObjects<Row>('SELECT entity, op FROM sync_outbox ORDER BY seq')
      .map((r) => `${String(r.entity)}:${String(r.op)}`);
    expect(queued).toEqual(['character:upsert', 'character:upsert', 'character:delete']);
    const [change] = drainOutbox(db, 10);
    expect(change!.row).toMatchObject({
      name: 'Pebble',
      level: 35,
      deleted_at: expect.any(String),
    });
    expect(change!.row).not.toHaveProperty('id');
  });
});

describe('character sync', () => {
  let db: Sqlite;
  let seq = 0;
  beforeEach(async () => {
    db = await openAt(Infinity);
    seq = 0;
  });

  const remote = (row: Record<string, unknown>): TaggedRow => {
    seq += 1;
    return {
      entity: 'character',
      row: {
        origin_device: 'dev-b',
        updated_at: seq,
        deleted_at: null,
        created_at: 1,
        last_used_at: 0,
        job_id: null,
        level: 1,
        stat_str: null,
        stat_dex: null,
        stat_int: null,
        stat_luk: null,
        color: null,
        ...row,
      },
      seq,
      serverTime: new Date(1_800_000_000_000 + seq).toISOString(),
    };
  };

  it('applies a pulled character, then its update and its tombstone', () => {
    applyRemoteRows(db, [remote({ key: 'k1', name: 'Pebble', job_id: 400, level: 34 })]);
    expect(listCharacters(db)).toMatchObject([{ key: 'k1', name: 'Pebble', level: 34 }]);
    applyRemoteRows(db, [remote({ key: 'k1', name: 'Pebble', job_id: 410, level: 35 })]);
    expect(listCharacters(db)[0]).toMatchObject({ jobId: 410, level: 35 });
    applyRemoteRows(db, [remote({ key: 'k1', name: 'Pebble', deleted_at: 'now' })]);
    expect(listCharacters(db)).toEqual([]);
  });

  it('keeps a class id the installed dataset may not know', () => {
    applyRemoteRows(db, [remote({ key: 'k2', name: 'Visitor', job_id: 9999 })]);
    expect(listCharacters(db)[0]!.jobId).toBe(9999);
  });

  it('converges when two devices add a character with the same name', async () => {
    const server = createMockSyncServer();
    const backend = (d: Sqlite): SyncBackend => ({
      drainOutbox: (limit) => Promise.resolve(drainOutbox(d, limit)),
      markOutboxSynced: (seqs, applied) => Promise.resolve(markOutboxSynced(d, seqs, applied)),
      applyRemoteRows: (rows) => Promise.resolve(applyRemoteRows(d, rows)),
      replaceAllFromSnapshot: (rows) => Promise.resolve(replaceAllFromSnapshot(d, rows)),
      rekeyLocal: (entity, from, to) => Promise.resolve(rekeyLocal(d, entity, from, to)),
      getSyncMeta: () => Promise.resolve(getSyncMeta(d)),
      setCursor: (cursor) => Promise.resolve(setCursor(d, cursor)),
      pendingCount: () => Promise.resolve(pendingCount(d)),
    });
    const engine = (d: Sqlite) =>
      new SyncEngine({
        provider: createMockSyncProvider({ server }),
        backend: backend(d),
        invalidate: () => {},
      });

    const a = await openAt(Infinity);
    createCharacter(a, { name: 'Pebble', jobId: 400, level: 34 });
    bootstrapSyncAccount(a, 'acct');
    await engine(a).syncNow();

    const b = await openAt(Infinity);
    createCharacter(b, { name: 'Pebble', jobId: 410, level: 36 });
    bootstrapSyncAccount(b, 'acct');
    await engine(b).syncNow();
    await engine(a).syncNow();

    expect(server.rows('character').filter((r) => r.name === 'Pebble')).toHaveLength(1);
    expect(listCharacters(a).map((c) => c.name)).toEqual(['Pebble']);
    expect(listCharacters(b).map((c) => c.name)).toEqual(['Pebble']);
    expect(listCharacters(a)[0]!.key).toBe(listCharacters(b)[0]!.key);
  });

  it('drops a character deleted elsewhere even after ticking a quest for it offline', async () => {
    const server = createMockSyncServer();
    const engine = (d: Sqlite) =>
      new SyncEngine({
        provider: createMockSyncProvider({ server }),
        backend: {
          drainOutbox: (limit) => Promise.resolve(drainOutbox(d, limit)),
          markOutboxSynced: (seqs, applied) => Promise.resolve(markOutboxSynced(d, seqs, applied)),
          applyRemoteRows: (rows) => Promise.resolve(applyRemoteRows(d, rows)),
          replaceAllFromSnapshot: (rows) => Promise.resolve(replaceAllFromSnapshot(d, rows)),
          rekeyLocal: (entity, from, to) => Promise.resolve(rekeyLocal(d, entity, from, to)),
          getSyncMeta: () => Promise.resolve(getSyncMeta(d)),
          setCursor: (cursor) => Promise.resolve(setCursor(d, cursor)),
          pendingCount: () => Promise.resolve(pendingCount(d)),
        },
        invalidate: () => {},
      });

    const a = await openAt(Infinity);
    const moss = createCharacter(a, { name: 'Moss', level: 70 });
    bootstrapSyncAccount(a, 'acct');
    await engine(a).syncNow();
    const b = await openAt(Infinity);
    bootstrapSyncAccount(b, 'acct');
    await engine(b).syncNow();

    deleteCharacter(b, listCharacters(b)[0]!.id);
    await engine(b).syncNow();
    markQuestsDone(a, moss.id, [6001]);
    await engine(a).syncNow();

    expect(listCharacters(a)).toEqual([]);
    expect(listCharacters(b)).toEqual([]);
  });
});
