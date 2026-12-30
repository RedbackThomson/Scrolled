// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import { Sqlite } from '../sqlite';
import { getItemNamedSources, getItemSoldBy, getNpcShop } from '../queries/sources';
import {
  applyRulesFile,
  emptyRulesFile,
  parseRulesFile,
  ruleMatches,
  serializeRulesFile,
  type RulesFile,
} from './index';

let sql: Sqlite;

const ITEM_FLAGS = `cash, trade_block, account_sharable, only_one, quest_item, time_limited,
  expire_on_logout, pickup_block, not_sale, drop_block, trade_available`;

beforeEach(async () => {
  sql = new Sqlite({ logTag: 'sources-test' });
  await sql.open();
  sql.exec(`INSERT INTO npcs (id, name, source_path, placeholder_name) VALUES
    (1, 'Shopkeeper', 's', 0), (2, 'Trader', 's', 0)`);
  sql.exec(`INSERT INTO maps (id, name, source_path) VALUES (100, 'Market', 's')`);
  sql.exec(`INSERT INTO items (id, name, source_path, string_path, ${ITEM_FLAGS}) VALUES
    (2000000, 'Red Potion', 's', 's', 0,0,0,0,0,0,0,0,0,0,0),
    (4000000, 'Shell', 's', 's', 0,0,0,0,0,0,0,0,0,0,0),
    (4031000, 'Ticket', 's', 's', 0,0,0,0,0,0,0,0,0,0,0)`);
});

const ref = (id: number, name = '') => ({ id, name });
const file = (f: Partial<RulesFile>): RulesFile => ({ ...emptyRulesFile(), ...f });

describe('shops and named sources', () => {
  it('writes shops and sources, skipping rows that name something missing', () => {
    const report = applyRulesFile(
      sql,
      file({
        shops: [
          { id: 's1', npc: ref(1), item: ref(2000000), price: { mesos: 50 } },
          { id: 's2', npc: ref(2), item: ref(2000000), price: { item: ref(4031000), amount: 2 } },
          { id: 's3', npc: ref(1), item: ref(4000000) },
          { id: 's4', npc: ref(9), item: ref(4000000) },
        ],
        sources: [
          {
            id: 'n1',
            name: 'Holiday box',
            map: ref(100),
            chance: 5,
            items: [{ item: ref(4000000) }, { item: ref(4031000), chance: 1 }, { item: ref(1) }],
          },
        ],
      }),
    );
    expect(report.sources).toEqual({ shops: 3, sourceItems: 2, missing: 2 });
    expect(getItemSoldBy(sql, 2000000)).toEqual([
      {
        npcId: 2,
        name: 'Trader',
        price: { mesos: null, item: { id: 4031000, name: 'Ticket' }, amount: 2 },
        note: null,
      },
      { npcId: 1, name: 'Shopkeeper', price: { mesos: 50, item: null, amount: null }, note: null },
    ]);
    expect(getNpcShop(sql, 1).map((o) => [o.name, o.price.mesos])).toEqual([
      ['Shell', null],
      ['Red Potion', 50],
    ]);
    expect(getItemNamedSources(sql, 4031000)).toMatchObject([
      { name: 'Holiday box', map: { id: 100, name: 'Market' }, chance: 1 },
    ]);
    expect(getItemNamedSources(sql, 4000000)[0]!.chance).toBe(5);

    applyRulesFile(sql, null);
    expect(getItemSoldBy(sql, 2000000)).toEqual([]);
    expect(getItemNamedSources(sql, 4000000)).toEqual([]);
  });

  it('counts shops and named sources as known sources', () => {
    const noSource = () =>
      ruleMatches(sql, {
        type: 'item',
        match: 'all',
        conditions: [{ field: 'knownSource', op: 'no' }],
      }).sort();
    expect(noSource()).toEqual([2000000, 4000000, 4031000]);
    applyRulesFile(
      sql,
      file({
        shops: [{ id: 's1', npc: ref(1), item: ref(2000000) }],
        sources: [{ id: 'n1', name: 'Box', items: [{ item: ref(4000000) }] }],
      }),
    );
    expect(noSource()).toEqual([4031000]);
  });

  it('opens files whose entry references carry extra keys', () => {
    const f = {
      ...emptyRulesFile(),
      shops: [{ id: 's', npc: { id: 1, name: 'Shopkeeper', type: 'npc' }, item: ref(2000000) }],
    };
    expect(parseRulesFile(JSON.stringify(f)).shops![0]!.npc).toEqual({ id: 1, name: 'Shopkeeper' });
  });

  it('keeps older files and rejects bad prices', () => {
    const old = parseRulesFile(serializeRulesFile(emptyRulesFile()));
    expect(old.shops).toBeUndefined();
    const bad = {
      ...emptyRulesFile(),
      shops: [{ id: 's', npc: ref(1), item: ref(2), price: { mesos: -5 } }],
    };
    expect(() => parseRulesFile(JSON.stringify(bad))).toThrow(/shops/);
  });
});
