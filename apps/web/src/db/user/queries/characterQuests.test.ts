// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import { Sqlite, type Row } from '@scrolled/game-db/db/sqlite';
import type { TaggedRow } from '@scrolled/sync-core';
import { USER_MIGRATIONS } from '../migrations';
import { createCharacter, deleteCharacter, listCharacters } from './characters';
import { countDoneQuests, listDoneQuestIds, markQuestsDone, unmarkQuests } from './characterQuests';
import { applyRemoteRows, drainOutbox, rekeyLocal } from './sync';

async function openAt(version: number): Promise<Sqlite> {
  const db = new Sqlite({
    logTag: 'character-quests-test',
    migrations: USER_MIGRATIONS.filter((m) => m.version <= version),
  });
  await db.open();
  return db;
}

const queued = (db: Sqlite) =>
  db
    .selectObjects<Row>('SELECT entity, op FROM sync_outbox ORDER BY seq')
    .map((r) => `${String(r.entity)}:${String(r.op)}`);

describe('finished quests migration', () => {
  it('lands on a user DB that already has characters', async () => {
    const db = await openAt(13);
    const c = createCharacter(db, { name: 'Pebble', jobId: 400, level: 34 });
    db.exec(USER_MIGRATIONS.find((m) => m.version === 14)!.sql);
    expect(listCharacters(db).map((x) => x.name)).toEqual(['Pebble']);
    expect(listDoneQuestIds(db, c.id)).toEqual([]);
    expect(markQuestsDone(db, c.id, [2000])).toEqual([2000]);
  });
});

describe('finished quests', () => {
  let db: Sqlite;
  beforeEach(async () => {
    db = await openAt(Infinity);
  });

  it('returns only newly ticked quests so Undo reverses exactly those', () => {
    const c = createCharacter(db, { name: 'Pebble', level: 34 });
    expect(markQuestsDone(db, c.id, [1, 2])).toEqual([1, 2]);
    expect(markQuestsDone(db, c.id, [3, 2, 1, 3])).toEqual([3]);
    unmarkQuests(db, c.id, [3]);
    expect(listDoneQuestIds(db, c.id)).toEqual([1, 2]);
  });

  it('keeps each character apart and counts them', () => {
    const a = createCharacter(db, { name: 'A', level: 1 });
    const b = createCharacter(db, { name: 'B', level: 1 });
    markQuestsDone(db, a.id, [1, 2]);
    markQuestsDone(db, b.id, [2]);
    expect(countDoneQuests(db)).toEqual({ [a.id]: 2, [b.id]: 1 });
  });

  it('keeps a tick whose quest a newer dataset may not have', () => {
    const c = createCharacter(db, { name: 'A', level: 1 });
    markQuestsDone(db, c.id, [987654321]);
    expect(listDoneQuestIds(db, c.id)).toEqual([987654321]);
  });

  it('queues ticks under the character key and tombstones them with the character', () => {
    const c = createCharacter(db, { name: 'Pebble', level: 34 });
    db.exec('DELETE FROM sync_outbox');
    markQuestsDone(db, c.id, [7]);
    const [tick] = drainOutbox(db, 10);
    expect(tick).toMatchObject({
      entity: 'character_quest',
      row: { character_key: c.key, quest_id: 7 },
    });
    db.exec('DELETE FROM sync_outbox');
    deleteCharacter(db, c.id);
    expect(queued(db)).toEqual(['character_quest:delete', 'character:delete']);
    expect(drainOutbox(db, 10).map((ch) => ch.entity)).toEqual(['character_quest', 'character']);
  });

  it('applies pulled ticks once their character exists and drops them on a tombstone', () => {
    const at = (n: number) => new Date(1_800_000_000_000 + n).toISOString();
    const tick = (seq: number, extra: Record<string, unknown> = {}): TaggedRow => ({
      entity: 'character_quest',
      row: {
        character_key: 'ck',
        quest_id: 42,
        done_at: 1,
        updated_at: seq,
        origin_device: 'dev-b',
        deleted_at: null,
        ...extra,
      },
      seq,
      serverTime: at(seq),
    });
    applyRemoteRows(db, [tick(1)]);
    expect(db.selectValue<number>('SELECT COUNT(*) FROM character_quests')).toBe(0);

    applyRemoteRows(db, [
      {
        entity: 'character',
        row: {
          key: 'ck',
          name: 'Remote',
          level: 50,
          created_at: 1,
          last_used_at: 0,
          updated_at: 2,
          origin_device: 'dev-b',
          deleted_at: null,
        },
        seq: 2,
        serverTime: at(2),
      },
      tick(3),
    ]);
    const c = listCharacters(db)[0]!;
    expect(listDoneQuestIds(db, c.id)).toEqual([42]);
    applyRemoteRows(db, [tick(4, { deleted_at: 'now' })]);
    expect(listDoneQuestIds(db, c.id)).toEqual([]);
  });

  it('re-points queued ticks when sync merges the character under another key', () => {
    const c = createCharacter(db, { name: 'Pebble', level: 34 });
    markQuestsDone(db, c.id, [5]);
    rekeyLocal(db, 'character', c.key, 'server-key');
    const tick = drainOutbox(db, 10).find((ch) => ch.entity === 'character_quest');
    expect(tick?.row.character_key).toBe('server-key');
  });
});
