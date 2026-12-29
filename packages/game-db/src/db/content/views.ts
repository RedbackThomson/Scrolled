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

export function setHiddenViews(sql: Sqlite, on: boolean): boolean {
  for (const [table] of SHADOWED) sql.exec(`DROP VIEW IF EXISTS temp.${table}`);
  const any = on && sql.selectValue('SELECT 1 FROM main.content_hidden LIMIT 1') != null;
  if (!any) return false;
  for (const [table, kind] of SHADOWED) {
    sql.exec(
      `CREATE TEMP VIEW ${table} AS SELECT * FROM main.${table}
       WHERE id NOT IN (SELECT id FROM main.content_hidden WHERE kind = '${kind}')`,
    );
  }
  return true;
}
