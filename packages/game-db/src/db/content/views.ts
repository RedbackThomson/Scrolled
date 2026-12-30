import type { Sqlite } from '../sqlite';
import type { HiddenKind } from './fields';

/**
 * Hidden entries leave every read by shadowing each entity table with a
 * temporary view of the same name. SQLite resolves bare table names in the
 * temp schema first, so lists, search, counts and related links all skip
 * hidden rows without each query knowing. Writes and direct lookups name
 * `main.<table>` and see everything.
 */
const SHADOWED: readonly [table: string, kind: HiddenKind][] = [
  ['items', 'item'],
  ['equips', 'equip'],
  ['mobs', 'mob'],
  ['npcs', 'npc'],
  ['maps', 'map'],
  ['quests', 'quest'],
];

/**
 * Link tables read with LEFT JOINs would keep a hidden end as a row with no
 * name, so they drop rows that point at a hidden entry too.
 */
const LINKS: readonly [
  table: string,
  ends: readonly [column: string, kinds: readonly HiddenKind[]][],
][] = [
  [
    'map_mobs',
    [
      ['map_id', ['map']],
      ['mob_id', ['mob']],
    ],
  ],
  [
    'map_npcs',
    [
      ['map_id', ['map']],
      ['npc_id', ['npc']],
    ],
  ],
  [
    'map_mob_grind',
    [
      ['map_id', ['map']],
      ['mob_id', ['mob']],
    ],
  ],
  [
    'mob_summons',
    [
      ['parent_id', ['mob']],
      ['child_id', ['mob']],
    ],
  ],
  [
    'mob_drops',
    [
      ['mob_id', ['mob']],
      ['item_id', ['item', 'equip']],
    ],
  ],
];

export function setHiddenViews(sql: Sqlite, on: boolean): boolean {
  for (const [table] of [...SHADOWED, ...LINKS]) sql.exec(`DROP VIEW IF EXISTS temp.${table}`);
  const any = on && sql.selectValue('SELECT 1 FROM main.content_hidden LIMIT 1') != null;
  if (!any) return false;
  for (const [table, kind] of SHADOWED) {
    sql.exec(
      `CREATE TEMP VIEW ${table} AS SELECT * FROM main.${table}
       WHERE id NOT IN (SELECT id FROM main.content_hidden WHERE kind = '${kind}')`,
    );
  }
  for (const [table, ends] of LINKS) {
    const where = ends
      .map(
        ([col, kinds]) =>
          `${col} NOT IN (SELECT id FROM main.content_hidden WHERE kind IN (${kinds.map((k) => `'${k}'`).join(', ')}))`,
      )
      .join(' AND ');
    sql.exec(`CREATE TEMP VIEW ${table} AS SELECT * FROM main.${table} WHERE ${where}`);
  }
  return true;
}
