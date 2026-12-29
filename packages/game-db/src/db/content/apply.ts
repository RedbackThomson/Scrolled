import type { Sqlite } from '../sqlite';
import { compileMatchQuery } from './compile';
import {
  CONTENT_FIELDS,
  CONTENT_TYPE_DEFS,
  CONTENT_TYPES,
  type ContentType,
  type HiddenKind,
} from './fields';
import {
  serializeRulesFile,
  type ContentRule,
  type Correction,
  type EntryChoice,
  type LinkCorrection,
  type LinkKind,
  type RulesFile,
  type ValueCorrection,
} from './rulesFile';

/**
 * Applying a rules file: put back the game files' values from the last apply,
 * write the corrections, then work out what is hidden. Corrections go first
 * so a mob given a map stops matching "appears on no map".
 */

export type CorrectionStatus = 'applied' | 'changed' | 'missing' | 'unchanged';

export interface CorrectionResult {
  id: string;
  status: CorrectionStatus;
  /** What the game files hold now, when it differs from what the author saw. */
  current?: string | number | null;
}

export interface ApplyReport {
  hidden: Record<HiddenKind, number>;
  corrections: CorrectionResult[];
}

interface LinkTable {
  table: string;
  fromCol: string;
  toCol: string;
  fromType: ContentType;
  toTable: string[];
}

export const LINK_TABLES: Record<LinkKind, LinkTable> = {
  mobDrop: {
    table: 'mob_drops',
    fromCol: 'mob_id',
    toCol: 'item_id',
    fromType: 'mob',
    toTable: ['items', 'equips'],
  },
  mobMap: {
    table: 'map_mobs',
    fromCol: 'mob_id',
    toCol: 'map_id',
    fromType: 'mob',
    toTable: ['maps'],
  },
  npcMap: {
    table: 'map_npcs',
    fromCol: 'npc_id',
    toCol: 'map_id',
    fromType: 'npc',
    toTable: ['maps'],
  },
};

const LINK_TABLE_NAMES = new Set(Object.values(LINK_TABLES).map((l) => l.table));
const LINK_COLUMNS: Record<string, string[]> = {
  mob_drops: ['mob_id', 'item_id'],
  map_mobs: ['map_id', 'mob_id', 'count'],
  map_npcs: ['map_id', 'npc_id', 'x', 'y'],
};

/** Every (table, column) a correction may write. Nothing else is touched. */
function correctableColumn(
  type: ContentType,
  field: string,
): { table: string; column: string } | null {
  const f = CONTENT_FIELDS[type].find((x) => x.id === field);
  if (!f?.column) return null;
  return { table: CONTENT_TYPE_DEFS[type].table, column: f.column };
}

const ALLOWED_VALUE_COLUMNS = new Set(
  CONTENT_TYPES.flatMap((t) =>
    CONTENT_FIELDS[t]
      .filter((f) => f.column)
      .map((f) => `${CONTENT_TYPE_DEFS[t].table}.${f.column}`),
  ),
);

export function revertCorrections(sql: Sqlite): void {
  for (const r of sql.selectObjects<{
    table_name: string;
    id: number;
    column_name: string;
    value: string | number | null;
  }>('SELECT table_name, id, column_name, value FROM main.content_value_originals')) {
    if (!ALLOWED_VALUE_COLUMNS.has(`${r.table_name}.${r.column_name}`)) continue;
    sql.exec(`UPDATE main.${r.table_name} SET ${r.column_name} = ? WHERE id = ?`, [r.value, r.id]);
  }
  for (const r of sql.selectObjects<{ table_name: string; op: string; row_json: string }>(
    'SELECT table_name, op, row_json FROM main.content_link_edits ORDER BY seq DESC',
  )) {
    if (!LINK_TABLE_NAMES.has(r.table_name)) continue;
    const cols = LINK_COLUMNS[r.table_name]!;
    const row = JSON.parse(r.row_json) as Record<string, number | null>;
    if (r.op === 'add') {
      const keys = cols.filter((c) => c !== 'count' && c !== 'x' && c !== 'y');
      sql.exec(
        `DELETE FROM main.${r.table_name} WHERE ${keys.map((c) => `${c} = ?`).join(' AND ')}`,
        keys.map((c) => row[c] ?? null),
      );
    } else {
      sql.exec(
        `INSERT OR IGNORE INTO main.${r.table_name} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
        cols.map((c) => row[c] ?? null),
      );
    }
  }
  sql.exec('DELETE FROM main.content_value_originals');
  sql.exec('DELETE FROM main.content_link_edits');
  sql.exec('DELETE FROM main.content_edits');
}

function exists(sql: Sqlite, table: string, id: number): boolean {
  return sql.selectValue(`SELECT 1 FROM main.${table} WHERE id = ?`, [id]) != null;
}

function applyValue(sql: Sqlite, c: ValueCorrection): CorrectionResult {
  const target = correctableColumn(c.type, c.field);
  if (!target) return { id: c.id, status: 'missing' };
  const { table, column } = target;
  const def = CONTENT_TYPE_DEFS[c.type];
  const row = sql.selectObject<{ v: string | number | null }>(
    `SELECT ${column} AS v FROM main.${table} t WHERE t.id = ?${def.base ? ` AND ${def.base}` : ''}`,
    [c.entity.id],
  );
  if (!row) return { id: c.id, status: 'missing' };
  const current = row.v;
  sql.exec(
    `INSERT OR IGNORE INTO main.content_value_originals (table_name, id, column_name, value) VALUES (?, ?, ?, ?)`,
    [table, c.entity.id, column, current],
  );
  sql.exec(`UPDATE main.${table} SET ${column} = ? WHERE id = ?`, [c.to, c.entity.id]);
  sql.exec(
    `INSERT OR REPLACE INTO main.content_edits (kind, id, field, note) VALUES (?, ?, ?, ?)`,
    [def.hiddenKind, c.entity.id, c.field, c.note ?? null],
  );
  // Loose on purpose: the file may store 5 where SQLite holds '5'.
  const same = current == c.from;
  return same ? { id: c.id, status: 'applied' } : { id: c.id, status: 'changed', current };
}

function linkExists(sql: Sqlite, lt: LinkTable, from: number, to: number): boolean {
  return (
    sql.selectValue(`SELECT 1 FROM main.${lt.table} WHERE ${lt.fromCol} = ? AND ${lt.toCol} = ?`, [
      from,
      to,
    ]) != null
  );
}

function applyLink(sql: Sqlite, c: LinkCorrection): CorrectionResult {
  const lt = LINK_TABLES[c.link];
  const fromTable = CONTENT_TYPE_DEFS[lt.fromType].table;
  if (!exists(sql, fromTable, c.from.id) || !lt.toTable.some((t) => exists(sql, t, c.to.id))) {
    return { id: c.id, status: 'missing' };
  }
  const present = linkExists(sql, lt, c.from.id, c.to.id);
  const kind = CONTENT_TYPE_DEFS[lt.fromType].hiddenKind;
  const field = c.link;
  if (c.op === 'add') {
    if (present) return { id: c.id, status: 'unchanged' };
    const row: Record<string, number | null> = { [lt.fromCol]: c.from.id, [lt.toCol]: c.to.id };
    const cols = Object.keys(row);
    sql.exec(
      `INSERT INTO main.${lt.table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
      cols.map((k) => row[k]!),
    );
    sql.exec('INSERT INTO main.content_link_edits (table_name, op, row_json) VALUES (?, ?, ?)', [
      lt.table,
      'add',
      JSON.stringify(row),
    ]);
  } else {
    if (!present) return { id: c.id, status: 'unchanged' };
    const cols = LINK_COLUMNS[lt.table]!;
    const rows = sql.selectObjects<Record<string, number | null>>(
      `SELECT ${cols.join(', ')} FROM main.${lt.table} WHERE ${lt.fromCol} = ? AND ${lt.toCol} = ?`,
      [c.from.id, c.to.id],
    );
    for (const row of rows) {
      sql.exec('INSERT INTO main.content_link_edits (table_name, op, row_json) VALUES (?, ?, ?)', [
        lt.table,
        'remove',
        JSON.stringify(row),
      ]);
    }
    sql.exec(`DELETE FROM main.${lt.table} WHERE ${lt.fromCol} = ? AND ${lt.toCol} = ?`, [
      c.from.id,
      c.to.id,
    ]);
  }
  const toTable = lt.toTable.find((t) => exists(sql, t, c.to.id))!;
  const toKind: HiddenKind = toTable === 'items' ? 'item' : toTable === 'equips' ? 'equip' : 'map';
  for (const [k, id] of [
    [kind, c.from.id],
    [toKind, c.to.id],
  ] as const) {
    sql.exec(
      `INSERT OR REPLACE INTO main.content_edits (kind, id, field, note) VALUES (?, ?, ?, ?)`,
      [k, id, field, c.note ?? null],
    );
  }
  return { id: c.id, status: 'applied' };
}

export function applyCorrections(
  sql: Sqlite,
  corrections: readonly Correction[],
): CorrectionResult[] {
  return corrections.map((c) => (c.kind === 'value' ? applyValue(sql, c) : applyLink(sql, c)));
}

export function ruleMatches(
  sql: Sqlite,
  rule: Pick<ContentRule, 'type' | 'match' | 'conditions'>,
): number[] {
  const q = compileMatchQuery(rule.type, rule.match, rule.conditions);
  if (!q) return [];
  return sql
    .selectObjects<{ id: number }>(q.sql, q.params.length ? q.params : undefined)
    .map((r) => r.id);
}

export interface Decision {
  hidden: boolean;
  by: 'choice' | 'keepRule' | 'hideRule' | null;
  choice?: EntryChoice;
  keepRules: ContentRule[];
  hideRules: ContentRule[];
}

/**
 * Which decision wins for each entry: a choice about the entry beats every
 * rule, a Keep rule beats a Hide rule, and rule order never matters.
 */
export function decide(
  choice: EntryChoice | undefined,
  keepRules: ContentRule[],
  hideRules: ContentRule[],
): Decision {
  if (choice)
    return { hidden: choice.decision === 'hide', by: 'choice', choice, keepRules, hideRules };
  if (keepRules.length) return { hidden: false, by: 'keepRule', keepRules, hideRules };
  if (hideRules.length) return { hidden: true, by: 'hideRule', keepRules, hideRules };
  return { hidden: false, by: null, keepRules, hideRules };
}

export interface VisibilityResult {
  /** Hidden ids per kind, with the reason a visitor may see. */
  hidden: Map<HiddenKind, Map<number, string | null>>;
}

export function computeVisibility(
  sql: Sqlite,
  file: Pick<RulesFile, 'rules' | 'choices'>,
  matchCache?: Map<string, number[]>,
): VisibilityResult {
  const hidden = new Map<HiddenKind, Map<number, string | null>>();
  for (const type of CONTENT_TYPES) {
    const kind = CONTENT_TYPE_DEFS[type].hiddenKind;
    const out = hidden.get(kind) ?? new Map<number, string | null>();
    hidden.set(kind, out);
    const keep = new Map<number, ContentRule>();
    const hide = new Map<number, ContentRule>();
    for (const rule of file.rules) {
      if (!rule.enabled || rule.type !== type) continue;
      const key = JSON.stringify([rule.type, rule.match, rule.conditions]);
      const ids = matchCache?.get(key) ?? ruleMatches(sql, rule);
      matchCache?.set(key, ids);
      const into = rule.action === 'keep' ? keep : hide;
      for (const id of ids) if (!into.has(id)) into.set(id, rule);
    }
    const choices = new Map<number, EntryChoice>();
    for (const c of file.choices) if (c.type === type) choices.set(c.id, c);
    for (const [id, rule] of hide) {
      if (keep.has(id) || choices.has(id)) continue;
      out.set(id, rule.note?.trim() || null);
    }
    for (const c of choices.values()) {
      if (c.decision === 'hide') out.set(c.id, c.note?.trim() || null);
    }
  }
  return { hidden };
}

export function writeVisibility(sql: Sqlite, result: VisibilityResult): Record<HiddenKind, number> {
  sql.exec('DELETE FROM main.content_hidden');
  const counts = { quest: 0, mob: 0, item: 0, equip: 0, map: 0, npc: 0 } as Record<
    HiddenKind,
    number
  >;
  for (const [kind, ids] of result.hidden) {
    for (const [id, reason] of ids) {
      sql.exec('INSERT OR REPLACE INTO main.content_hidden (kind, id, reason) VALUES (?, ?, ?)', [
        kind,
        id,
        reason,
      ]);
    }
    counts[kind] =
      sql.selectValue<number>('SELECT COUNT(*) FROM main.content_hidden WHERE kind = ?', [kind]) ??
      0;
  }
  return counts;
}

/**
 * Apply a rules file to the game database, or clear one with `null`. Safe to
 * re-run: the previous file's corrections are reverted first, so changing a
 * rule never needs a fresh import.
 */
export function applyRulesFile(sql: Sqlite, file: RulesFile | null): ApplyReport {
  return sql.transaction(() => {
    revertCorrections(sql);
    if (!file) {
      sql.exec('DELETE FROM main.content_hidden');
      sql.exec('DELETE FROM main.content_rules');
      return { hidden: { quest: 0, mob: 0, item: 0, equip: 0, map: 0, npc: 0 }, corrections: [] };
    }
    const corrections = applyCorrections(sql, file.corrections);
    const hidden = writeVisibility(sql, computeVisibility(sql, file));
    sql.exec(
      `INSERT INTO main.content_rules (id, file_json, applied_at) VALUES (1, ?, ?)
       ON CONFLICT(id) DO UPDATE SET file_json = excluded.file_json, applied_at = excluded.applied_at`,
      [serializeRulesFile(file), new Date().toISOString()],
    );
    return { hidden, corrections };
  });
}

export function storedRulesFileJson(sql: Sqlite): string | null {
  return sql.selectValue<string>('SELECT file_json FROM main.content_rules WHERE id = 1');
}

export function getHiddenReason(
  sql: Sqlite,
  kind: HiddenKind,
  id: number,
): { hidden: boolean; reason: string | null } {
  const row = sql.selectObject<{ reason: string | null }>(
    'SELECT reason FROM main.content_hidden WHERE kind = ? AND id = ?',
    [kind, id],
  );
  return row ? { hidden: true, reason: row.reason } : { hidden: false, reason: null };
}

export function getAuthorEdits(
  sql: Sqlite,
  kind: HiddenKind,
  id: number,
): { field: string; note: string | null }[] {
  return sql.selectObjects<{ field: string; note: string | null }>(
    'SELECT field, note FROM main.content_edits WHERE kind = ? AND id = ? ORDER BY field',
    [kind, id],
  );
}
