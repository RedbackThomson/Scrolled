import type { Sqlite } from '../sqlite';
import { compileMatchQuery } from './compile';
import { EDITABLE_COLUMNS, findEditField, invalidReason } from './editFields';
import { CONTENT_TYPE_DEFS, CONTENT_TYPES, type ContentType, type HiddenKind } from './fields';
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

export type CorrectionStatus = 'applied' | 'changed' | 'missing' | 'unchanged' | 'invalid';

export interface CorrectionResult {
  id: string;
  status: CorrectionStatus;
  /** What the game files hold now, when it differs from what the author saw. */
  current?: string | number | null;
  /** Why an invalid correction was skipped. */
  reason?: string;
}

export interface ApplyReport {
  hidden: Record<HiddenKind, number>;
  corrections: CorrectionResult[];
  /** Shop rows and named-source items written, and those naming something not in the dataset. */
  sources: { shops: number; sourceItems: number; missing: number };
}

interface LinkTable {
  table: string;
  fromCol: string;
  toCol: string;
  fromType: ContentType;
  toTables: string[];
  /** Columns that tell this link apart from others in the same table. */
  fixed?: Record<string, string>;
  amountCol?: string;
  /** Position column a new row needs, numbered after the last one. */
  idxCol?: string;
  /** Every column, so a removed row comes back whole. */
  columns: string[];
}

const QUEST_REQ_COLUMNS = ['quest_id', 'kind', 'target_id', 'amount'];
const questReq = (kind: string, toTables: string[]): LinkTable => ({
  table: 'quest_requirements',
  fromCol: 'quest_id',
  toCol: 'target_id',
  fromType: 'quest',
  toTables,
  fixed: { kind },
  amountCol: 'amount',
  columns: QUEST_REQ_COLUMNS,
});

export const LINK_TABLES: Record<LinkKind, LinkTable> = {
  mobDrop: {
    table: 'mob_drops',
    fromCol: 'mob_id',
    toCol: 'item_id',
    fromType: 'mob',
    toTables: ['items', 'equips'],
    columns: ['mob_id', 'item_id'],
  },
  mobMap: {
    table: 'map_mobs',
    fromCol: 'mob_id',
    toCol: 'map_id',
    fromType: 'mob',
    toTables: ['maps'],
    columns: ['map_id', 'mob_id', 'count'],
  },
  npcMap: {
    table: 'map_npcs',
    fromCol: 'npc_id',
    toCol: 'map_id',
    fromType: 'npc',
    toTables: ['maps'],
    columns: ['map_id', 'npc_id', 'x', 'y'],
  },
  questReward: {
    table: 'quest_rewards',
    fromCol: 'quest_id',
    toCol: 'target_id',
    fromType: 'quest',
    toTables: ['items', 'equips'],
    fixed: { kind: 'item' },
    amountCol: 'amount',
    idxCol: 'idx',
    columns: ['quest_id', 'kind', 'idx', 'target_id', 'amount', 'prop', 'job', 'gender', 'period'],
  },
  questItem: questReq('item', ['items', 'equips']),
  questMob: questReq('mob', ['mobs']),
  questPre: questReq('questPre', ['quests']),
};

const LINK_BY_TABLE = new Map(Object.values(LINK_TABLES).map((l) => [l.table, l]));

const TABLE_KIND: Record<string, HiddenKind> = {
  items: 'item',
  equips: 'equip',
  maps: 'map',
  mobs: 'mob',
  quests: 'quest',
  npcs: 'npc',
};

export function revertCorrections(sql: Sqlite): void {
  for (const r of sql.selectObjects<{
    table_name: string;
    id: number;
    column_name: string;
    value: string | number | null;
  }>('SELECT table_name, id, column_name, value FROM main.content_value_originals')) {
    if (!EDITABLE_COLUMNS.has(`${r.table_name}.${r.column_name}`)) continue;
    sql.exec(`UPDATE main.${r.table_name} SET ${r.column_name} = ? WHERE id = ?`, [r.value, r.id]);
  }
  for (const r of sql.selectObjects<{ table_name: string; op: string; row_json: string }>(
    'SELECT table_name, op, row_json FROM main.content_link_edits ORDER BY seq DESC',
  )) {
    const lt = LINK_BY_TABLE.get(r.table_name);
    if (!lt) continue;
    const row = JSON.parse(r.row_json) as Record<string, string | number | null>;
    if (r.op === 'add') {
      const keys = [lt.fromCol, lt.toCol, ...Object.keys(lt.fixed ?? {})];
      if (lt.idxCol) keys.push(lt.idxCol);
      sql.exec(
        `DELETE FROM main.${lt.table} WHERE ${keys.map((c) => `${c} IS ?`).join(' AND ')}`,
        keys.map((c) => row[c] ?? null),
      );
    } else {
      sql.exec(
        `INSERT OR IGNORE INTO main.${lt.table} (${lt.columns.join(', ')}) VALUES (${lt.columns.map(() => '?').join(', ')})`,
        lt.columns.map((c) => row[c] ?? null),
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

function markEdited(sql: Sqlite, kind: HiddenKind, id: number, field: string, note?: string) {
  sql.exec(
    `INSERT OR REPLACE INTO main.content_edits (kind, id, field, note) VALUES (?, ?, ?, ?)`,
    [kind, id, field, note ?? null],
  );
}

function applyValue(sql: Sqlite, c: ValueCorrection): CorrectionResult {
  const f = findEditField(c.type, c.field);
  if (!f) return { id: c.id, status: 'missing' };
  const reason = invalidReason(f, c.to);
  if (reason) return { id: c.id, status: 'invalid', reason };
  if (f.ref && c.to !== null && !exists(sql, CONTENT_TYPE_DEFS[f.ref].table, c.to as number)) {
    return {
      id: c.id,
      status: 'invalid',
      reason: `${f.label} points at something not in the dataset`,
    };
  }
  const def = CONTENT_TYPE_DEFS[c.type];
  const { table } = def;
  const row = sql.selectObject<{ v: string | number | null }>(
    `SELECT ${f.column} AS v FROM main.${table} t WHERE t.id = ?${def.base ? ` AND ${def.base}` : ''}`,
    [c.entity.id],
  );
  if (!row) return { id: c.id, status: 'missing' };
  const current = row.v;
  sql.exec(
    `INSERT OR IGNORE INTO main.content_value_originals (table_name, id, column_name, value) VALUES (?, ?, ?, ?)`,
    [table, c.entity.id, f.column, current],
  );
  sql.exec(`UPDATE main.${table} SET ${f.column} = ? WHERE id = ?`, [c.to, c.entity.id]);
  if (c.type === 'quest' && c.field in SCALAR_REWARDS) {
    mirrorQuestReward(sql, c.entity.id, SCALAR_REWARDS[c.field]!, c.to as number | null);
  }
  markEdited(sql, def.hiddenKind, c.entity.id, c.field, c.note);
  // Loose on purpose: the file may store 5 where SQLite holds '5'.
  const same = current == c.from;
  return same ? { id: c.id, status: 'applied' } : { id: c.id, status: 'changed', current };
}

/** Quest fields the quest's own reward rows also hold, keyed by field id. */
const SCALAR_REWARDS: Record<string, string> = { exp: 'exp', meso: 'meso', fame: 'fame' };

/**
 * Quest pages read EXP, mesos and fame from the reward rows while lists read
 * the quest's columns, so a correction rewrites the row too. Old rows are kept
 * as link edits, so reverting puts them back.
 */
function mirrorQuestReward(sql: Sqlite, questId: number, kind: string, value: number | null) {
  const lt = LINK_TABLES.questReward;
  const rows = sql.selectObjects<Record<string, string | number | null>>(
    `SELECT ${lt.columns.join(', ')} FROM main.quest_rewards WHERE quest_id = ? AND kind = ?`,
    [questId, kind],
  );
  for (const row of rows) {
    sql.exec('INSERT INTO main.content_link_edits (table_name, op, row_json) VALUES (?, ?, ?)', [
      'quest_rewards',
      'remove',
      JSON.stringify(row),
    ]);
  }
  sql.exec('DELETE FROM main.quest_rewards WHERE quest_id = ? AND kind = ?', [questId, kind]);
  if (value == null) return;
  const idx =
    rows[0]?.idx ??
    (sql.selectValue<number>('SELECT MAX(idx) FROM main.quest_rewards WHERE quest_id = ?', [
      questId,
    ]) ?? -1) + 1;
  const row = { quest_id: questId, kind, idx, target_id: null, amount: value };
  sql.exec(
    'INSERT INTO main.quest_rewards (quest_id, kind, idx, target_id, amount) VALUES (?, ?, ?, ?, ?)',
    [questId, kind, idx, null, value],
  );
  sql.exec('INSERT INTO main.content_link_edits (table_name, op, row_json) VALUES (?, ?, ?)', [
    'quest_rewards',
    'add',
    JSON.stringify(row),
  ]);
}

function linkWhere(lt: LinkTable, from: number, to: number) {
  const fixed = Object.entries(lt.fixed ?? {});
  return {
    clause: [`${lt.fromCol} = ?`, `${lt.toCol} = ?`, ...fixed.map(([k]) => `${k} = ?`)].join(
      ' AND ',
    ),
    params: [from, to, ...fixed.map(([, v]) => v)],
  };
}

function removeRows(sql: Sqlite, lt: LinkTable, from: number, to: number) {
  const w = linkWhere(lt, from, to);
  for (const row of sql.selectObjects<Record<string, string | number | null>>(
    `SELECT ${lt.columns.join(', ')} FROM main.${lt.table} WHERE ${w.clause}`,
    w.params,
  )) {
    sql.exec('INSERT INTO main.content_link_edits (table_name, op, row_json) VALUES (?, ?, ?)', [
      lt.table,
      'remove',
      JSON.stringify(row),
    ]);
  }
  sql.exec(`DELETE FROM main.${lt.table} WHERE ${w.clause}`, w.params);
}

function addRow(sql: Sqlite, lt: LinkTable, from: number, to: number, amount?: number) {
  const row: Record<string, string | number | null> = {
    [lt.fromCol]: from,
    [lt.toCol]: to,
    ...lt.fixed,
  };
  if (lt.amountCol) row[lt.amountCol] = amount ?? null;
  if (lt.idxCol) {
    row[lt.idxCol] =
      (sql.selectValue<number>(
        `SELECT MAX(${lt.idxCol}) FROM main.${lt.table} WHERE ${lt.fromCol} = ?`,
        [from],
      ) ?? -1) + 1;
  }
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
}

function applyLink(sql: Sqlite, c: LinkCorrection): CorrectionResult {
  const lt = LINK_TABLES[c.link];
  const fromTable = CONTENT_TYPE_DEFS[lt.fromType].table;
  const toTable = lt.toTables.find((t) => exists(sql, t, c.to.id));
  if (!exists(sql, fromTable, c.from.id) || !toTable) return { id: c.id, status: 'missing' };
  const w = linkWhere(lt, c.from.id, c.to.id);
  const amounts = sql
    .selectObjects<{
      a: number | null;
    }>(`SELECT ${lt.amountCol ?? 'NULL'} AS a FROM main.${lt.table} WHERE ${w.clause}`, w.params)
    .map((r) => r.a);
  if (c.op === 'add') {
    const sameAmount = c.amount === undefined || amounts.some((a) => a === c.amount);
    if (amounts.length && sameAmount) return { id: c.id, status: 'unchanged' };
    if (amounts.length) removeRows(sql, lt, c.from.id, c.to.id);
    addRow(sql, lt, c.from.id, c.to.id, c.amount);
  } else {
    if (!amounts.length) return { id: c.id, status: 'unchanged' };
    removeRows(sql, lt, c.from.id, c.to.id);
  }
  markEdited(sql, CONTENT_TYPE_DEFS[lt.fromType].hiddenKind, c.from.id, c.link, c.note);
  markEdited(sql, TABLE_KIND[toTable]!, c.to.id, c.link, c.note);
  return { id: c.id, status: 'applied' };
}

export function applyCorrections(
  sql: Sqlite,
  corrections: readonly Correction[],
): CorrectionResult[] {
  return corrections.map((c) => (c.kind === 'value' ? applyValue(sql, c) : applyLink(sql, c)));
}

const ITEM_TABLES = ['items', 'equips'];

/** Writes the file's shops and named sources, skipping rows that name something not in the dataset. */
export function writeSources(
  sql: Sqlite,
  file: Pick<RulesFile, 'shops' | 'sources'> | null,
): ApplyReport['sources'] {
  sql.exec('DELETE FROM main.content_shop_items');
  sql.exec('DELETE FROM main.content_source_items');
  sql.exec('DELETE FROM main.content_sources');
  const out = { shops: 0, sourceItems: 0, missing: 0 };
  if (!file) return out;
  const isItem = (id: number) => ITEM_TABLES.some((t) => exists(sql, t, id));
  for (const s of file.shops ?? []) {
    const price = s.price;
    const priceItem = price && 'item' in price ? price.item.id : null;
    if (!exists(sql, 'npcs', s.npc.id) || !isItem(s.item.id) || (priceItem && !isItem(priceItem))) {
      out.missing++;
      continue;
    }
    sql.exec(
      `INSERT OR REPLACE INTO main.content_shop_items
         (npc_id, item_id, price_mesos, price_item_id, price_amount, note) VALUES (?, ?, ?, ?, ?, ?)`,
      [
        s.npc.id,
        s.item.id,
        price && 'mesos' in price ? price.mesos : null,
        priceItem,
        price && 'amount' in price ? price.amount : null,
        s.note ?? null,
      ],
    );
    out.shops++;
  }
  for (const src of file.sources ?? []) {
    const npc = src.npc && exists(sql, 'npcs', src.npc.id) ? src.npc.id : null;
    const map = src.map && exists(sql, 'maps', src.map.id) ? src.map.id : null;
    sql.exec(
      'INSERT OR REPLACE INTO main.content_sources (id, name, npc_id, map_id, chance, note) VALUES (?, ?, ?, ?, ?, ?)',
      [src.id, src.name, npc, map, src.chance ?? null, src.note ?? null],
    );
    for (const it of src.items) {
      if (!isItem(it.item.id)) {
        out.missing++;
        continue;
      }
      sql.exec(
        'INSERT OR REPLACE INTO main.content_source_items (source_id, item_id, chance) VALUES (?, ?, ?)',
        [src.id, it.item.id, it.chance ?? null],
      );
      out.sourceItems++;
    }
  }
  return out;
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
      return {
        hidden: { quest: 0, mob: 0, item: 0, equip: 0, map: 0, npc: 0 },
        corrections: [],
        sources: writeSources(sql, null),
      };
    }
    const corrections = applyCorrections(sql, file.corrections);
    const sources = writeSources(sql, file);
    const hidden = writeVisibility(sql, computeVisibility(sql, file));
    sql.exec(
      `INSERT INTO main.content_rules (id, file_json, applied_at) VALUES (1, ?, ?)
       ON CONFLICT(id) DO UPDATE SET file_json = excluded.file_json, applied_at = excluded.applied_at`,
      [serializeRulesFile(file), new Date().toISOString()],
    );
    return { hidden, corrections, sources };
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
