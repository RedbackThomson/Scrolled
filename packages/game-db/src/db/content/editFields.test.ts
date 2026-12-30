// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import { Sqlite } from '../sqlite';
import {
  ContentWorkbench,
  EDIT_FIELDS,
  applyRulesFile,
  emptyRulesFile,
  findEditField,
  invalidReason,
  type Correction,
  type RulesFile,
} from './index';

let sql: Sqlite;

beforeEach(async () => {
  sql = new Sqlite({ logTag: 'edit-fields-test' });
  await sql.open();
  const x = (q: string) => sql.exec(q);
  x(`INSERT INTO npcs (id, name, source_path, placeholder_name) VALUES
      (1, 'Guide', 's', 0), (2, 'Elder', 's', 0)`);
  x(`INSERT INTO maps (id, name, street_name, source_path) VALUES (100, 'Field', 'Town', 's')`);
  x(`INSERT INTO mobs (id, name, level, hp, exp, is_boss, source_path) VALUES
      (500, 'Snail', 1, 8, 3, 0, 's'), (501, 'Big Snail', 30, 9000, 500, 1, 's')`);
  x(`INSERT INTO items (id, name, source_path, string_path, cash, trade_block, account_sharable,
       only_one, quest_item, time_limited, expire_on_logout, pickup_block, not_sale, drop_block,
       trade_available)
     VALUES (4000000, 'Snail Shell', 's', 's', 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0)`);
  x(`INSERT INTO quests (id, name, start_npc_id, required_level, reward_exp, source_path) VALUES
      (10, 'Shells', 1, 10, 100, 's'), (11, 'More Shells', 1, 15, 200, 's')`);
  x(
    `INSERT INTO quest_rewards (quest_id, kind, idx, target_id, amount) VALUES (10, 'exp', 0, NULL, 100)`,
  );
});

let seq = 0;
const value = (
  type: Extract<Correction, { kind: 'value' }>['type'],
  id: number,
  field: string,
  from: string | number | null,
  to: string | number | null,
): Correction => ({
  id: `c${++seq}`,
  kind: 'value',
  type,
  entity: { id, name: '' },
  field,
  from,
  to,
});
const link = (
  kind: Extract<Correction, { kind: 'link' }>['link'],
  op: 'add' | 'remove',
  from: number,
  to: number,
  amount?: number,
): Correction => ({
  id: `c${++seq}`,
  kind: 'link',
  link: kind,
  op,
  from: { id: from, name: '' },
  to: { id: to, name: '' },
  ...(amount !== undefined ? { amount } : {}),
});
const file = (corrections: Correction[]): RulesFile => ({ ...emptyRulesFile(), corrections });
const one = (q: string, params?: (string | number)[]) => sql.selectObject(q, params);

describe('editable fields', () => {
  it('gives every field a known column and a unique id per type', () => {
    for (const [type, fields] of Object.entries(EDIT_FIELDS)) {
      const ids = fields.map((f) => f.id);
      expect(new Set(ids).size, type).toBe(ids.length);
    }
    // Ids older rules files use still resolve.
    expect(findEditField('map', 'area')?.column).toBe('street_name');
    expect(findEditField('quest', 'meso')?.column).toBe('reward_meso');
  });

  it('checks values against the field', () => {
    const f = (type: 'quest' | 'mob' | 'equip' | 'item', id: string) => findEditField(type, id)!;
    expect(invalidReason(f('mob', 'level'), 300)).toMatch(/0 to 255/);
    expect(invalidReason(f('mob', 'level'), 2.5)).toMatch(/whole number/);
    expect(invalidReason(f('mob', 'level'), null)).toBeNull();
    expect(invalidReason(f('mob', 'boss'), null)).toMatch(/can’t be empty/);
    expect(invalidReason(f('mob', 'boss'), 2)).toMatch(/yes or no/);
    expect(invalidReason(f('mob', 'name'), ' ')).toMatch(/can’t be empty/);
    expect(invalidReason(f('quest', 'ends'), '2026-02-30')).toMatch(/real date/);
    expect(invalidReason(f('quest', 'ends'), '2026-02-28')).toBeNull();
    expect(invalidReason(f('quest', 'jobs'), '[100,110]')).toBeNull();
    expect(invalidReason(f('quest', 'jobs'), '{')).toMatch(/list of jobs/);
    expect(invalidReason(f('mob', 'elements'), 'F3I1')).toBeNull();
    expect(invalidReason(f('mob', 'elements'), 'Z9')).toMatch(/readable/);
    expect(invalidReason(f('equip', 'requiredJob'), 40)).toMatch(/classes/);
  });

  it('applies, reports and reverts value corrections of every kind', () => {
    const report = applyRulesFile(
      sql,
      file([
        value('mob', 500, 'boss', 0, 1),
        value('mob', 501, 'hp', 9000, null),
        value('mob', 500, 'level', 1, 999),
        value('quest', 10, 'jobs', null, '[100]'),
        value('quest', 10, 'ends', null, '2026-12-31'),
        value('quest', 10, 'endNpc', null, 2),
        value('quest', 11, 'startNpc', 1, 77),
        value('quest', 10, 'fame', null, 0),
      ]),
    );
    expect(report.corrections.map((c) => c.status)).toEqual([
      'applied',
      'applied',
      'invalid',
      'applied',
      'applied',
      'applied',
      'invalid',
      'applied',
    ]);
    expect(report.corrections[2]!.reason).toMatch(/0 to 255/);
    expect(one('SELECT is_boss, level FROM mobs WHERE id = 500')).toEqual({ is_boss: 1, level: 1 });
    expect(one('SELECT hp FROM mobs WHERE id = 501')).toEqual({ hp: null });
    expect(one('SELECT reward_fame, end_npc_id FROM quests WHERE id = 10')).toEqual({
      reward_fame: 0,
      end_npc_id: 2,
    });
    applyRulesFile(sql, null);
    expect(one('SELECT is_boss FROM mobs WHERE id = 500')).toEqual({ is_boss: 0 });
    expect(one('SELECT hp FROM mobs WHERE id = 501')).toEqual({ hp: 9000 });
    expect(one('SELECT reward_fame, required_jobs_json FROM quests WHERE id = 10')).toEqual({
      reward_fame: null,
      required_jobs_json: null,
    });
  });

  it('keeps a quest’s reward rows in step with its corrected EXP and fame', () => {
    const rewards = () =>
      sql.selectObjects(
        `SELECT kind, amount FROM quest_rewards WHERE quest_id = 10 AND kind IN ('exp', 'fame') ORDER BY kind`,
      );
    applyRulesFile(
      sql,
      file([value('quest', 10, 'exp', 100, 2500), value('quest', 10, 'fame', null, 3)]),
    );
    expect(one('SELECT reward_exp FROM quests WHERE id = 10')).toEqual({ reward_exp: 2500 });
    expect(rewards()).toEqual([
      { kind: 'exp', amount: 2500 },
      { kind: 'fame', amount: 3 },
    ]);
    applyRulesFile(sql, file([value('quest', 10, 'exp', 100, null)]));
    expect(rewards()).toEqual([]);
    applyRulesFile(sql, null);
    expect(rewards()).toEqual([{ kind: 'exp', amount: 100 }]);
    expect(one('SELECT reward_exp FROM quests WHERE id = 10')).toEqual({ reward_exp: 100 });
  });

  it('adds, re-counts and removes quest links, and puts them back', () => {
    const count = (q: string) => Number(sql.selectValue(q));
    applyRulesFile(
      sql,
      file([
        link('questReward', 'add', 10, 4000000, 5),
        link('questItem', 'add', 11, 4000000, 20),
        link('questMob', 'add', 11, 500, 10),
        link('questPre', 'add', 11, 10),
      ]),
    );
    expect(
      one(`SELECT idx, amount FROM quest_rewards WHERE quest_id = 10 AND kind = 'item'`),
    ).toEqual({ idx: 1, amount: 5 });
    expect(count(`SELECT COUNT(*) FROM quest_requirements WHERE quest_id = 11`)).toBe(3);

    const wb = new ContentWorkbench(sql);
    const shell = wb.entry('item', 4000000)!;
    expect(shell.links.find((l) => l.key === 'rewardedBy')!.rows).toMatchObject([
      { id: 10, amount: 5 },
    ]);
    expect(shell.links.find((l) => l.key === 'neededBy')!.rows).toMatchObject([
      { id: 11, amount: 20 },
    ]);
    const quest = wb.entry('quest', 11)!;
    expect(quest.links.find((l) => l.key === 'needs')!.rows).toMatchObject([{ id: 10 }]);
    expect(quest.fields.find((f) => f.id === 'startNpc')).toMatchObject({
      value: 1,
      display: 'Guide',
    });
    expect(wb.entry('npc', 1)!.links.find((l) => l.key === 'starts')!.rows).toHaveLength(2);

    const again = applyRulesFile(
      sql,
      file([
        link('questReward', 'add', 10, 4000000, 5),
        link('questItem', 'add', 11, 4000000, 20),
        link('questItem', 'add', 11, 4000000, 30),
        link('questMob', 'remove', 11, 500),
      ]),
    );
    expect(again.corrections.map((c) => c.status)).toEqual([
      'applied',
      'applied',
      'applied',
      'unchanged',
    ]);
    expect(
      one(`SELECT amount FROM quest_requirements WHERE quest_id = 11 AND kind = 'item'`),
    ).toEqual({ amount: 30 });
    applyRulesFile(sql, null);
    expect(count(`SELECT COUNT(*) FROM quest_requirements`)).toBe(0);
    expect(count(`SELECT COUNT(*) FROM quest_rewards`)).toBe(1);
  });
});
