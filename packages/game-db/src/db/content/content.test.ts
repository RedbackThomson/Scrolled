// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import { Sqlite } from '../sqlite';
import { DbApi } from '../queries';
import {
  applyRulesFile,
  compileMatchQuery,
  computeVisibility,
  decide,
  emptyRulesFile,
  exampleRules,
  isAbsenceCondition,
  parseRulesFile,
  ruleMatches,
  RulesFileError,
  serializeRulesFile,
  type ContentRule,
  type RulesFile,
} from './index';

async function seed(sql: Sqlite) {
  const x = (q: string, p: (string | number | null)[] = []) => sql.exec(q, p);
  x(`INSERT INTO npcs (id, name, source_path, placeholder_name) VALUES
      (1, 'Tae Gong', 's', 0), (2, 'NPC 2', 's', 1), (3, 'NPC 3', 's', 1)`);
  x(`INSERT INTO maps (id, name, street_name, source_path) VALUES
      (100, 'Ferry', 'Town', 's'), (200, NULL, NULL, 's'), (300, 'Altar', 'Cave', 's')`);
  x(`INSERT INTO map_npcs (map_id, npc_id, x, y) VALUES (100, 1, 0, 0), (100, 3, 0, 0)`);
  x(`INSERT INTO quests (id, name, start_npc_id, required_level, reward_exp, available_until, source_path) VALUES
      (10, 'Help Hunt the Snails', 1, 10, 500, NULL, 's'),
      (11, '태공의 아내사랑', 1, 35, 12000, '2005-12-24T00:00', 's'),
      (12, 'Lost Quest', 2, 30, 0, NULL, 's'),
      (13, 'Placeholder But Placed', 3, 50, 100, NULL, 's'),
      (14, 'Café Visit', 1, 20, 100, '2030-01-01T00:00', 's')`);
  x(
    `INSERT INTO quest_requirements (quest_id, kind, target_id, amount) VALUES (10, 'questPre', 11, 2)`,
  );
  x(`INSERT INTO mobs (id, name, level, hp, exp, is_boss, source_path) VALUES
      (500, 'Snail', 1, 8, 3, 0, 's'),
      (501, 'Zakum''s Arm 1', 140, 33000000, 1344000, 1, 's'),
      (502, 'Snow Blower', 1, 10, 30, 0, 's')`);
  x(`INSERT INTO map_mobs (map_id, mob_id, count) VALUES (100, 500, 4), (300, 502, NULL)`);
  x(
    `INSERT INTO items (id, name, category, source_path) VALUES (4000, 'Snail Shell', 'Etc', 's'), (4031, 'Old Fox''s Tail', 'Etc', 's')`,
  );
  x(`INSERT INTO mob_drops (mob_id, item_id) VALUES (500, 4000)`);
  x(`INSERT INTO equips (id, name, required_level, equip_type, source_path) VALUES
      (1000, 'Blue Sneakers', 31, NULL, 's'), (1300, 'Red Craven', 100, 'claw', 's')`);
}

const rule = (r: Partial<ContentRule>): ContentRule => ({
  id: 'r',
  name: 'r',
  enabled: true,
  action: 'hide',
  type: 'quest',
  match: 'all',
  conditions: [],
  ...r,
});

const file = (f: Partial<RulesFile>): RulesFile => ({ ...emptyRulesFile(), ...f });

describe('content rules', () => {
  let sql: Sqlite;
  beforeEach(async () => {
    sql = new Sqlite({ logTag: 'content-test' });
    await sql.open();
    await seed(sql);
  });

  const ids = (r: Partial<ContentRule>) => ruleMatches(sql, rule(r)).sort((a, b) => a - b);

  describe('operators', () => {
    it.each([
      ['contains', 'snail', [10]],
      ['notContains', 'snail', [11, 12, 13, 14]],
      ['startsWith', 'lost', [12]],
      ['equals', 'LOST QUEST', [12]],
    ] as const)('text %s', (op, value, expected) => {
      expect(ids({ conditions: [{ field: 'name', op, value }] })).toEqual(expected);
    });

    it('treats LIKE wildcards in values literally', () => {
      expect(ids({ conditions: [{ field: 'name', op: 'contains', value: '%' }] })).toEqual([]);
      expect(ids({ conditions: [{ field: 'name', op: 'contains', value: '_' }] })).toEqual([]);
    });

    it('detects letters outside Latin script, not languages', () => {
      expect(ids({ conditions: [{ field: 'name', op: 'nonLatin' }] })).toEqual([11]);
      // Accented Latin is still Latin script.
      expect(ids({ conditions: [{ field: 'name', op: 'latinOnly' }] })).toEqual([10, 12, 13, 14]);
    });

    it.each([
      ['gte', 30, [11, 12, 13]],
      ['lte', 20, [10, 14]],
      ['eq', 35, [11]],
      ['gt', 35, [13]],
      ['lt', 20, [10]],
    ] as const)('number %s', (op, value, expected) => {
      expect(ids({ conditions: [{ field: 'level', op, value }] })).toEqual(expected);
    });

    it.each([
      ['before', '2026-12-29', [11]],
      ['after', '2026-12-29', [14]],
      ['set', undefined, [11, 14]],
      ['unset', undefined, [10, 12, 13]],
    ] as const)('date %s', (op, value, expected) => {
      expect(ids({ conditions: [{ field: 'ends', op, value }] })).toEqual(expected);
    });

    it('yes and no', () => {
      expect(ids({ conditions: [{ field: 'npcPlaceholder', op: 'yes' }] })).toEqual([12, 13]);
      expect(ids({ conditions: [{ field: 'npcOnMap', op: 'no' }] })).toEqual([12]);
    });

    it('calculated values and link counts', () => {
      expect(ids({ type: 'mob', conditions: [{ field: 'expPerHp', op: 'gt', value: 1 }] })).toEqual(
        [502],
      );
      // A mob on a map with an unknown spawn point still counts as on it.
      expect(ids({ type: 'mob', conditions: [{ field: 'maps', op: 'eq', value: 0 }] })).toEqual([
        501,
      ]);
      expect(ids({ type: 'item', conditions: [{ field: 'knownSource', op: 'no' }] })).toEqual([
        4031,
      ]);
    });

    it('counts a mob another mob spawns as evidence it is in the game', () => {
      const noEvidence = {
        type: 'mob' as const,
        conditions: [{ field: 'evidence', op: 'eq' as const, value: 0 }],
      };
      expect(ids(noEvidence)).toEqual([501]);
      sql.exec(`INSERT INTO mob_summons (parent_id, child_id, kind) VALUES (500, 501, 'summon')`);
      expect(
        ids({ type: 'mob', conditions: [{ field: 'spawnedBy', op: 'gte', value: 1 }] }),
      ).toEqual([501]);
      expect(ids(noEvidence)).toEqual([]);
    });

    it('splits equips and weapons', () => {
      expect(ids({ type: 'equip', conditions: [{ field: 'level', op: 'gte', value: 0 }] })).toEqual(
        [1000],
      );
      expect(
        ids({ type: 'weapon', conditions: [{ field: 'level', op: 'gte', value: 0 }] }),
      ).toEqual([1300]);
    });

    it('supports all/any with one level of grouping', () => {
      expect(
        ids({
          match: 'all',
          conditions: [
            { field: 'level', op: 'gte', value: 30 },
            {
              group: 'any',
              conditions: [
                { field: 'name', op: 'nonLatin' },
                { field: 'npcOnMap', op: 'no' },
              ],
            },
          ],
        }),
      ).toEqual([11, 12]);
      expect(
        ids({
          match: 'any',
          conditions: [
            { field: 'level', op: 'eq', value: 10 },
            { field: 'level', op: 'eq', value: 50 },
          ],
        }),
      ).toEqual([10, 13]);
    });

    it('skips half-typed or unknown conditions instead of matching nothing', () => {
      expect(
        ids({
          conditions: [
            { field: 'level', op: 'gte', value: 30 },
            { field: 'level', op: 'lt', value: '' },
            { field: 'nope', op: 'yes' },
            { field: 'level', op: 'nonLatin' },
          ],
        }),
      ).toEqual([11, 12, 13]);
      expect(compileMatchQuery('quest', 'all', [])).toBeNull();
    });

    it('always binds values', () => {
      const q = compileMatchQuery('quest', 'all', [
        { field: 'name', op: 'contains', value: "'); DROP TABLE quests; --" },
      ])!;
      expect(q.sql).not.toContain('DROP');
      expect(q.params[0]).toContain('DROP');
      expect(
        ids({
          conditions: [{ field: 'name', op: 'contains', value: "'); DROP TABLE quests; --" }],
        }),
      ).toEqual([]);
    });

    it('flags conditions that rely on something missing', () => {
      expect(isAbsenceCondition('mob', { field: 'maps', op: 'eq', value: 0 })).toBe(true);
      expect(isAbsenceCondition('mob', { field: 'maps', op: 'gte', value: 1 })).toBe(false);
      expect(isAbsenceCondition('quest', { field: 'npcOnMap', op: 'no' })).toBe(true);
    });
  });

  describe('precedence', () => {
    it('choice beats every rule, keep beats hide, order never matters', () => {
      const hide = rule({ id: 'h', conditions: [{ field: 'level', op: 'gte', value: 1 }] });
      const keep = rule({
        id: 'k',
        action: 'keep',
        conditions: [{ field: 'level', op: 'eq', value: 35 }],
      });
      const choices = [
        { type: 'quest' as const, id: 10, name: 'Help Hunt the Snails', decision: 'keep' as const },
        { type: 'quest' as const, id: 14, name: 'Café Visit', decision: 'hide' as const },
      ];
      for (const rules of [
        [hide, keep],
        [keep, hide],
      ]) {
        const out = computeVisibility(sql, { rules, choices }).hidden.get('quest')!;
        expect([...out.keys()].sort()).toEqual([12, 13, 14]);
      }
      expect(decide(undefined, [keep], [hide]).hidden).toBe(false);
      expect(decide(choices[1], [keep], []).hidden).toBe(true);
    });

    it('ignores disabled rules, so examples change nothing', () => {
      const out = computeVisibility(sql, { rules: exampleRules('2026-12-29'), choices: [] });
      expect([...out.hidden.values()].every((m) => m.size === 0)).toBe(true);
    });

    it('example rule finds missing start NPCs through the placeholder mark', () => {
      const ex = exampleRules().find((r) => r.id === 'example-placeholder-npc')!;
      expect(ruleMatches(sql, ex)).toEqual([12]);
    });
  });

  describe('corrections', () => {
    it('applies before rules and reverts cleanly', () => {
      const f = file({
        rules: [rule({ type: 'mob', conditions: [{ field: 'maps', op: 'eq', value: 0 }] })],
        corrections: [
          {
            id: 'c1',
            kind: 'link',
            link: 'mobMap',
            op: 'add',
            from: { id: 501, name: "Zakum's Arm 1" },
            to: { id: 300, name: 'Altar' },
          },
          {
            id: 'c2',
            kind: 'value',
            type: 'npc',
            entity: { id: 2, name: 'NPC 2' },
            field: 'name',
            from: 'NPC 2',
            to: 'Royal Guard',
          },
          {
            id: 'c3',
            kind: 'link',
            link: 'mobDrop',
            op: 'remove',
            from: { id: 500, name: 'Snail' },
            to: { id: 4000, name: 'Snail Shell' },
          },
        ],
      });
      const report = applyRulesFile(sql, f);
      expect(report.corrections.map((c) => c.status)).toEqual(['applied', 'applied', 'applied']);
      expect(report.hidden.mob).toBe(0);
      expect(sql.selectValue('SELECT name FROM npcs WHERE id = 2')).toBe('Royal Guard');
      expect(sql.selectValue('SELECT COUNT(*) FROM mob_drops')).toBe(0);
      expect(sql.selectValue('SELECT COUNT(*) FROM content_edits')).toBeGreaterThan(0);

      applyRulesFile(sql, null);
      expect(sql.selectValue('SELECT name FROM npcs WHERE id = 2')).toBe('NPC 2');
      expect(sql.selectValue('SELECT COUNT(*) FROM mob_drops')).toBe(1);
      expect(sql.selectValue('SELECT COUNT(*) FROM map_mobs WHERE mob_id = 501')).toBe(0);
      expect(sql.selectValue('SELECT COUNT(*) FROM content_edits')).toBe(0);
    });

    it('re-applying does not stack corrections', () => {
      const f = file({
        corrections: [
          {
            id: 'c',
            kind: 'value',
            type: 'mob',
            entity: { id: 500, name: 'Snail' },
            field: 'level',
            from: 1,
            to: 5,
          },
        ],
      });
      applyRulesFile(sql, f);
      applyRulesFile(sql, f);
      expect(sql.selectValue('SELECT level FROM mobs WHERE id = 500')).toBe(5);
      applyRulesFile(sql, null);
      expect(sql.selectValue('SELECT level FROM mobs WHERE id = 500')).toBe(1);
    });

    it('flags a changed original but still applies the author value', () => {
      const report = applyRulesFile(
        sql,
        file({
          corrections: [
            {
              id: 'c',
              kind: 'value',
              type: 'mob',
              entity: { id: 500, name: 'Snail' },
              field: 'level',
              from: 3,
              to: 5,
            },
          ],
        }),
      );
      expect(report.corrections[0]).toEqual({ id: 'c', status: 'changed', current: 1 });
      expect(sql.selectValue('SELECT level FROM mobs WHERE id = 500')).toBe(5);
    });

    it('flags a missing entry and keeps going', () => {
      const report = applyRulesFile(
        sql,
        file({
          corrections: [
            {
              id: 'a',
              kind: 'value',
              type: 'mob',
              entity: { id: 9999, name: 'Gone' },
              field: 'level',
              from: 1,
              to: 2,
            },
            {
              id: 'b',
              kind: 'link',
              link: 'mobDrop',
              op: 'add',
              from: { id: 9999, name: 'Gone' },
              to: { id: 4000, name: 'x' },
            },
            {
              id: 'c',
              kind: 'value',
              type: 'mob',
              entity: { id: 500, name: 'Snail' },
              field: 'nope',
              from: 1,
              to: 2,
            },
            {
              id: 'd',
              kind: 'link',
              link: 'mobDrop',
              op: 'add',
              from: { id: 500, name: 'Snail' },
              to: { id: 4000, name: 'x' },
            },
          ],
        }),
      );
      expect(report.corrections.map((c) => c.status)).toEqual([
        'missing',
        'missing',
        'missing',
        'unchanged',
      ]);
    });

    it('never writes columns outside the allowlist', () => {
      const f = file({
        corrections: [
          {
            id: 'c',
            kind: 'value',
            type: 'mob',
            entity: { id: 500, name: 'Snail' },
            field: 'source_path',
            from: 's',
            to: 'x',
          },
        ],
      });
      expect(applyRulesFile(sql, f).corrections[0]!.status).toBe('missing');
      expect(sql.selectValue('SELECT source_path FROM mobs WHERE id = 500')).toBe('s');
    });
  });

  describe('rules file format', () => {
    it('round-trips', () => {
      const f = file({ name: 'Mine', rules: exampleRules('2026-12-29') });
      expect(parseRulesFile(serializeRulesFile(f))).toEqual(f);
    });

    it.each([
      ['not JSON', 'not json'],
      ['wrong format', JSON.stringify({ ...emptyRulesFile(), format: 'other' })],
      ['newer version', JSON.stringify({ ...emptyRulesFile(), version: 2 })],
      ['unknown key', JSON.stringify({ ...emptyRulesFile(), extra: 1 })],
      [
        'bad op',
        JSON.stringify({
          ...emptyRulesFile(),
          rules: [{ ...rule({}), conditions: [{ field: 'name', op: 'drop' }] }],
        } as unknown),
      ],
      [
        'deep nesting',
        JSON.stringify({
          ...emptyRulesFile(),
          rules: [
            {
              ...rule({}),
              conditions: [{ group: 'any', conditions: [{ group: 'all', conditions: [] }] }],
            },
          ],
        } as unknown),
      ],
      ['huge name', JSON.stringify({ ...emptyRulesFile(), name: 'x'.repeat(5000) })],
      [
        'non-integer id',
        JSON.stringify(file({ choices: [{ type: 'mob', id: 1.5, name: 'x', decision: 'hide' }] })),
      ],
      [
        'proto pollution',
        '{"__proto__":{"polluted":true},"format":"scrolled-rules","version":1,"name":"x","choices":[],"rules":[],"corrections":[]}',
      ],
    ])('rejects %s', (_label, text) => {
      expect(() => parseRulesFile(text)).toThrow(RulesFileError);
      expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    });
  });

  describe('website reads', () => {
    it('can still be wrapped in a Proxy, as the website worker does', async () => {
      const db = new DbApi(new Sqlite({ logTag: 'content-proxy-test' }));
      await db.open();
      const wrapped = new Proxy(db, {
        get(target, prop, receiver) {
          const value = Reflect.get(target, prop, receiver);
          return typeof value === 'function'
            ? (...args: unknown[]) => (value as (...a: unknown[]) => unknown).apply(target, args)
            : value;
        },
      });
      await expect(wrapped.clearAllData()).resolves.toBeUndefined();
    });

    it('hidden entries leave lists, search and counts; direct links still open', async () => {
      const db = new DbApi(new Sqlite({ logTag: 'content-views-test' }));
      await db.open();
      await db.upsertMobs([
        {
          id: 1,
          name: 'Shown',
          level: 1,
          hp: 1,
          mp: 0,
          exp: 1,
          isBoss: false,
          elementAttack: null,
          elementDefensesJson: null,
          magicDefense: null,
          physicalDefense: null,
          avoidability: null,
          accuracy: null,
          iconPath: null,
          iconData: null,
          sourcePath: 's',
        },
        {
          id: 2,
          name: 'Hidden',
          level: 1,
          hp: 1,
          mp: 0,
          exp: 1,
          isBoss: false,
          elementAttack: null,
          elementDefensesJson: null,
          magicDefense: null,
          physicalDefense: null,
          avoidability: null,
          accuracy: null,
          iconPath: null,
          iconData: null,
          sourcePath: 's',
        },
      ]);
      const f = file({
        choices: [
          { type: 'mob', id: 2, name: 'Hidden', decision: 'hide', note: 'Not on this server' },
        ],
      });
      await db.applyContentRules(serializeRulesFile(f));

      expect((await db.listMobs()).rows.map((m) => m.id)).toEqual([1]);
      expect(
        (await db.listSearchEntries()).filter((e) => e.entity === 'mob').map((e) => e.id),
      ).toEqual([1]);
      expect((await db.status()).counts.mobs).toBe(1);
      expect((await db.getMob(2))?.name).toBe('Hidden');
      expect(await db.getHiddenInfo('mob', 2)).toEqual({
        hidden: true,
        reason: 'Not on this server',
      });

      // Writes still work while hidden entries are shadowed.
      await db.upsertMobs([
        {
          id: 3,
          name: 'New',
          level: 1,
          hp: 1,
          mp: 0,
          exp: 1,
          isBoss: false,
          elementAttack: null,
          elementDefensesJson: null,
          magicDefense: null,
          physicalDefense: null,
          avoidability: null,
          accuracy: null,
          iconPath: null,
          iconData: null,
          sourcePath: 's',
        },
      ]);
      expect((await db.listMobs()).rows.map((m) => m.id)).toEqual([1, 3]);

      await db.setShowHiddenContent(true);
      expect((await db.listMobs()).total).toBe(3);
      await db.setShowHiddenContent(false);
      await db.applyContentRules(null);
      expect((await db.listMobs()).total).toBe(3);
    });
  });
});
