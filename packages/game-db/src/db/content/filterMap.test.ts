// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import type { ColumnFilter } from '@scrolled/list-filters';
import { Sqlite } from '../sqlite';
import {
  ContentWorkbench,
  LETTERS,
  conditionToFilter,
  filterColumns,
  filterToRuleItems,
  filtersToConditions,
  replaceChip,
  ruleChips,
  ruleMatches,
  type ContentType,
} from './index';

async function makeDb() {
  const sql = new Sqlite({ logTag: 'filter-map-test' });
  await sql.open();
  const x = (q: string) => sql.exec(q);
  x(`INSERT INTO npcs (id, name, source_path, placeholder_name) VALUES (1, 'Tae Gong', 's', 0)`);
  x(`INSERT INTO maps (id, name, street_name, source_path) VALUES
      (100, 'Ferry', 'Town', 's'), (200, NULL, NULL, 's'), (300, 'Altar', 'Cave', 's')`);
  x(`INSERT INTO quests (id, name, start_npc_id, required_level, reward_exp, available_until, source_path) VALUES
      (10, 'Help Hunt the Snails', 1, 10, 500, NULL, 's'),
      (11, '태공의 아내사랑', 1, 35, 12000, '2005-12-24T00:00', 's'),
      (12, 'Lost Quest', 1, 30, 0, NULL, 's'),
      (14, 'Café Visit', 1, 20, 100, '2030-01-01T00:00', 's')`);
  x(`INSERT INTO mobs (id, name, level, hp, exp, is_boss, source_path) VALUES
      (500, 'Snail', 1, 8, 3, 0, 's'),
      (501, 'Zakum''s Arm 1', 140, 33000000, 1344000, 1, 's'),
      (502, 'Snow Blower', 1, 10, 30, 0, 's')`);
  x(`INSERT INTO equips (id, name, required_level, slot, equip_type, source_path) VALUES
      (1000, 'Blue Sneakers', 31, 'Shoes', NULL, 's'),
      (1001, 'Red Cap', 10, 'Cap', NULL, 's'),
      (1300, 'Red Craven', 100, 'Weapon', 'claw', 's')`);
  return sql;
}

const TODAY = '2026-12-29';

describe('filters and rules share one mapping', () => {
  let sql: Sqlite;
  let wb: ContentWorkbench;
  beforeEach(async () => {
    sql = await makeDb();
    wb = new ContentWorkbench(sql);
  });

  /** The list filter and the rule made from it pick the same rows. */
  const same = (type: ContentType, filters: Record<string, ColumnFilter>) => {
    const listed = wb.browseIds({ type, filters }).sort((a, b) => a - b);
    const conditions = filtersToConditions(type, filters);
    const ruled = ruleMatches(sql, {
      id: 'r',
      name: 'r',
      enabled: true,
      action: 'hide',
      type,
      match: 'all',
      conditions,
    }).sort((a, b) => a - b);
    expect(ruled).toEqual(listed);
    return listed;
  };

  it.each([
    ['contains', [10]],
    ['prefix', [12]],
    ['suffix', [12]],
    ['equals', [12]],
    ['excludes', [11, 12, 14]],
  ] as const)('text %s', (mode, expected) => {
    const value =
      mode === 'contains'
        ? 'snail'
        : mode === 'excludes'
          ? 'snail'
          : mode === 'suffix'
            ? 'quest'
            : mode === 'prefix'
              ? 'lost'
              : 'lost quest';
    expect(same('quest', { name: { kind: 'string', mode, value } })).toEqual(expected);
  });

  it('alphabet, both ways', () => {
    expect(same('quest', { [`name${LETTERS}`]: { kind: 'range', min: 1, max: 1 } })).toEqual([11]);
    expect(same('quest', { [`name${LETTERS}`]: { kind: 'range', min: 0, max: 0 } })).toEqual([
      10, 12, 14,
    ]);
  });

  it('number ranges, open at either end', () => {
    expect(same('mob', { level: { kind: 'range', min: 2 } })).toEqual([501]);
    expect(same('mob', { hp: { kind: 'range', max: 9 } })).toEqual([500]);
    expect(same('mob', { level: { kind: 'range', min: 1, max: 1 } })).toEqual([500, 502]);
  });

  it('yes or no', () => {
    expect(same('mob', { boss: { kind: 'range', min: 1, max: 1 } })).toEqual([501]);
    expect(same('mob', { boss: { kind: 'range', min: 0, max: 0 } })).toEqual([500, 502]);
  });

  it('choices, one or several', () => {
    expect(same('equip', { slot: { kind: 'enum', values: ['Shoes'] } })).toEqual([1000]);
    expect(same('equip', { slot: { kind: 'enum', values: ['Shoes', 'Cap'] } })).toEqual([
      1000, 1001,
    ]);
    expect(same('map', { area: { kind: 'enum', values: ['Town', 'Cave'] } })).toEqual([100, 300]);
  });

  it('dates: set, unset, before and after', () => {
    expect(same('quest', { ends: { kind: 'enum', values: ['set'] } })).toEqual([11, 14]);
    expect(same('quest', { ends: { kind: 'enum', values: ['unset'] } })).toEqual([10, 12]);
    expect(same('quest', { ends: { kind: 'enum', values: [`before:${TODAY}`] } })).toEqual([11]);
    expect(same('quest', { ends: { kind: 'enum', values: [`after:${TODAY}`, 'unset'] } })).toEqual([
      10, 12, 14,
    ]);
  });

  it('several filters must all hold', () => {
    expect(
      same('mob', {
        level: { kind: 'range', max: 1 },
        name: { kind: 'string', mode: 'contains', value: 'sn' },
        boss: { kind: 'range', min: 0, max: 0 },
      }),
    ).toEqual([500, 502]);
  });

  it('a filter that selects nothing adds no condition', () => {
    expect(
      filtersToConditions('mob', { name: { kind: 'string', mode: 'contains', value: '' } }),
    ).toEqual([]);
    expect(filtersToConditions('mob', { nope: { kind: 'range', min: 1 } })).toEqual([]);
  });

  it('maps conditions back to the filters that show them', () => {
    const cases: [ContentType, Record<string, ColumnFilter>][] = [
      ['quest', { name: { kind: 'string', mode: 'excludes', value: 'x' } }],
      ['quest', { [`name${LETTERS}`]: { kind: 'range', min: 1, max: 1 } }],
      ['mob', { boss: { kind: 'range', min: 0, max: 0 } }],
      ['equip', { slot: { kind: 'enum', values: ['Shoes', 'Cap'] } }],
      ['quest', { ends: { kind: 'enum', values: [`before:${TODAY}`, 'unset'] } }],
    ];
    for (const [type, filters] of cases) {
      const [item] = filtersToConditions(type, filters);
      const [id, filter] = Object.entries(filters)[0]!;
      expect(conditionToFilter(type, item!)).toEqual({ columnId: id, filter });
    }
    expect(conditionToFilter('mob', { field: 'level', op: 'gte', value: 3 })).toEqual({
      columnId: 'level',
      filter: { kind: 'range', min: 3 },
    });
    expect(conditionToFilter('mob', { field: 'level', op: 'gt', value: 3 })).toBeNull();
  });

  it('builds filter columns from the field list', () => {
    const cols = filterColumns('equip', {
      today: TODAY,
      choices: { slot: wb.choiceValues('equip', 'slot') },
    });
    expect(cols.find((c) => c.id === 'slot')).toMatchObject({
      type: 'enum',
      enumOptions: ['Cap', 'Shoes'],
    });
    expect(cols.find((c) => c.id === 'cash')).toMatchObject({ type: 'boolean' });
    expect(cols.find((c) => c.id === 'name')).toMatchObject({ type: 'string' });
    expect(cols.find((c) => c.id === `name${LETTERS}`)).toMatchObject({ type: 'boolean' });
  });

  it('counts and histograms follow the filters', () => {
    expect(wb.countMany('mob', [{}, { boss: { kind: 'range', min: 1, max: 1 } }])).toEqual([3, 1]);
    const h = wb.histogram('mob', 'level', {})!;
    expect(h.min).toBe(1);
    expect(h.max).toBe(140);
    expect(h.bins.reduce((a, b) => a + b, 0)).toBe(3);
    expect(wb.histogram('mob', 'level', { boss: { kind: 'range', min: 0, max: 0 } })).toMatchObject(
      {
        min: 1,
        max: 1,
        bins: [2],
      },
    );
  });

  it('reads conditions back as one chip per filter', () => {
    const range = filterToRuleItems(
      'mob',
      'all',
      'level',
      { kind: 'range', min: 5, max: 9 },
      false,
    )!;
    expect(range).toEqual([
      { field: 'level', op: 'gte', value: 5 },
      { field: 'level', op: 'lte', value: 9 },
    ]);
    const items = [{ field: 'boss', op: 'yes' as const }, ...range];
    expect(ruleChips('mob', 'all', items)).toEqual([
      { indexes: [0], columnId: 'boss', filter: { kind: 'range', min: 1, max: 1 } },
      { indexes: [1, 2], columnId: 'level', filter: { kind: 'range', min: 5, max: 9 } },
    ]);

    const anyRange = filterToRuleItems(
      'mob',
      'any',
      'level',
      { kind: 'range', min: 5, max: 9 },
      false,
    )!;
    expect(ruleChips('mob', 'any', anyRange)).toEqual([
      { indexes: [0], columnId: 'level', filter: { kind: 'range', min: 5, max: 9 } },
    ]);
    expect(
      filterToRuleItems('mob', 'any', 'level', { kind: 'range', min: 5, max: 9 }, true),
    ).toBeNull();
    expect(
      filterToRuleItems('mob', 'any', 'level', { kind: 'range', min: 5, max: 5 }, true),
    ).toEqual([{ field: 'level', op: 'eq', value: 5 }]);

    const slots: ColumnFilter = { kind: 'enum', values: ['Cap', 'Shoes'] };
    const inAny = filterToRuleItems('equip', 'any', 'slot', slots, true)!;
    expect(inAny).toHaveLength(2);
    expect(ruleChips('equip', 'any', inAny)).toEqual([
      { indexes: [0, 1], columnId: 'slot', filter: slots },
    ]);
    expect(filterToRuleItems('equip', 'all', 'slot', slots, true)).toBeNull();

    const odd = { field: 'level', op: 'gt' as const, value: 3 };
    expect(ruleChips('mob', 'all', [odd])).toEqual([{ indexes: [0], item: odd }]);
  });

  it('replaces a chip in place', () => {
    const a = { field: 'a', op: 'yes' as const };
    const b = { field: 'b', op: 'yes' as const };
    const c = { field: 'c', op: 'yes' as const };
    const n = { field: 'n', op: 'no' as const };
    expect(replaceChip([a, b, c, b], [1, 3], [n])).toEqual([a, n, c]);
    expect(replaceChip([a], [], [n])).toEqual([a, n]);
    expect(replaceChip([a, b], [0], [])).toEqual([b]);
  });
});
