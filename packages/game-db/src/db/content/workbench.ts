import type { ColumnFilter, ColumnHistogram } from '@scrolled/list-filters';
import type { Sqlite } from '../sqlite';
import { actsAsBossSql } from '../queries/mobBosses';
import { escapeLikeLiteral } from '../queries/shared/filters';
import {
  LINK_TABLES,
  applyCorrections,
  computeVisibility,
  revertCorrections,
  writeSources,
  writeVisibility,
  type ApplyReport,
  type CorrectionResult,
} from './apply';
import { compileConditions, isAbsenceCondition } from './compile';
import { filtersToConditions } from './filterMap';
import {
  CONTENT_FIELDS,
  CONTENT_TYPE_DEFS,
  CONTENT_TYPES,
  findField,
  type ContentType,
  type HiddenKind,
} from './fields';
import { EDIT_FIELDS, type EditField } from './editFields';
import type {
  Condition,
  ConditionGroup,
  ContentRule,
  LinkKind,
  Price,
  RulesFile,
} from './rulesFile';

/**
 * The admin app's view of a dataset under a draft rules file. It uses the same
 * apply and visibility code as the website, so the two always agree.
 */

export type EntryDecision =
  | { by: 'choice'; hidden: boolean; overrides: string[] }
  | { by: 'keepRule'; hidden: false; rules: string[]; overridden: string[] }
  | { by: 'hideRule'; hidden: true; rules: string[] }
  | { by: null; hidden: false };

export interface BrowseQuery {
  type: ContentType;
  search?: string;
  match?: 'all' | 'any';
  conditions?: (Condition | ConditionGroup)[];
  /** List filters, turned into conditions through the shared mapping */
  filters?: Record<string, ColumnFilter>;
  status?: 'all' | 'visible' | 'hidden';
  sort?: { field: string; dir: 'asc' | 'desc' };
  offset?: number;
  limit?: number;
}

export interface BrowseRow {
  id: number;
  name: string;
  cols: Record<string, string | number | null>;
  decision: EntryDecision;
  /** Visible quests that need a hidden quest stay visible with a warning. */
  needsHidden?: boolean;
}

export interface Column {
  id: string;
  label: string;
  numeric: boolean;
}

const START_NPC_SQL = '(SELECT n.name FROM main.npcs n WHERE n.id = t.start_npc_id)';

export const BROWSE_COLUMNS: Record<ContentType, Column[]> = {
  quest: [
    { id: 'level', label: 'Lv', numeric: true },
    { id: 'exp', label: 'EXP', numeric: true },
    { id: 'startNpc', label: 'Start NPC', numeric: false },
  ],
  mob: [
    { id: 'level', label: 'Lv', numeric: true },
    { id: 'hp', label: 'HP', numeric: true },
    { id: 'exp', label: 'EXP', numeric: true },
    { id: 'maps', label: 'Maps', numeric: true },
  ],
  item: [
    { id: 'category', label: 'Category', numeric: false },
    { id: 'droppedBy', label: 'Dropped by', numeric: true },
    { id: 'neededBy', label: 'Needed by', numeric: true },
  ],
  equip: [
    { id: 'slot', label: 'Slot', numeric: false },
    { id: 'level', label: 'Lv', numeric: true },
    { id: 'droppedBy', label: 'Dropped by', numeric: true },
  ],
  weapon: [
    { id: 'weaponType', label: 'Type', numeric: false },
    { id: 'level', label: 'Lv', numeric: true },
    { id: 'attack', label: 'Attack', numeric: true },
  ],
  map: [
    { id: 'area', label: 'Area', numeric: false },
    { id: 'mobs', label: 'Mobs', numeric: true },
    { id: 'npcs', label: 'NPCs', numeric: true },
  ],
  npc: [
    { id: 'maps', label: 'Maps', numeric: true },
    { id: 'starts', label: 'Quests', numeric: true },
  ],
};

function columnSql(type: ContentType, id: string): string | null {
  if (type === 'quest' && id === 'startNpc') return START_NPC_SQL;
  return findField(type, id)?.sql ?? null;
}

const bind = (p: (string | number)[]) => (p.length ? p : undefined);

function nameSql(type: ContentType): string {
  return type === 'map' ? "COALESCE(NULLIF(t.name, ''), 'Unnamed map ' || t.id)" : 't.name';
}

interface TypeState {
  hide: Map<number, string[]>;
  keep: Map<number, string[]>;
  choices: Map<number, 'hide' | 'keep'>;
}

export interface DraftResult {
  corrections: CorrectionResult[];
  sources: ApplyReport['sources'];
  hidden: Record<HiddenKind, number>;
  ms: number;
}

export interface LinkRow {
  id: number;
  name: string;
  type: ContentType;
  spawnUnknown?: boolean;
  amount?: number | null;
  /** Set when the draft's corrections added this row or changed its amount. */
  origin?: 'added' | 'changed';
}

export interface EntryField extends EditField {
  /** What the table holds; a correction records this as its starting point. */
  value: string | number | null;
  /** The name of what a reference points at. */
  display?: string;
  /** What the site shows when a shared rule reads the value differently. */
  shown?: string | number | null;
  /** Why the site shows `shown`. */
  why?: string;
}

export interface EntryLinks {
  key: string;
  label: string;
  /** Set when the author can add and remove rows. */
  link?: LinkKind;
  side?: 'from' | 'to';
  /** Rows are quests whose `refField` points here, edited as values on the quest. */
  refField?: string;
  /** Each row carries an amount the author can set. */
  amounts?: boolean;
  rows: LinkRow[];
}

export interface EntryDetail {
  type: ContentType;
  id: number;
  name: string;
  /** Stored values, each correctable. */
  fields: EntryField[];
  /** Values worked out from other data, shown apart because they can't be edited. */
  facts: { field: string; label: string; kind: string; value: string | number | null }[];
  links: EntryLinks[];
  suggestions: { questId: number; questName: string; mobId: number; mobName: string }[];
  decision: EntryDecision;
  hiddenNeeds: LinkRow[];
}

export type PasteKind = 'drops' | 'shop' | 'source';

export interface PasteRow {
  line: number;
  /** The entries the row names, in column order: mob and item, NPC and item, or item. */
  hits: LinkRow[];
  price?: Price;
  /** Percent, for a source's items. */
  chance?: number;
  status: 'ready' | 'already' | 'notFound' | 'unreadable';
  /** What's wrong with a row that isn't ready, with close names when there are some. */
  problem?: string;
}

const PASTE_COLUMNS: Record<PasteKind, { label: string; types: ContentType[] }[]> = {
  drops: [
    { label: 'mob', types: ['mob'] },
    { label: 'item', types: ['item', 'equip', 'weapon'] },
  ],
  shop: [
    { label: 'NPC', types: ['npc'] },
    { label: 'item', types: ['item', 'equip', 'weapon'] },
  ],
  source: [{ label: 'item', types: ['item', 'equip', 'weapon'] }],
};

const NEEDS: Record<PasteKind, string> = {
  drops: 'Needs two columns: mob, then item.',
  shop: 'Needs an NPC and an item, then a price if there is one.',
  source: 'Needs an item, then a chance if there is one.',
};

export class ContentWorkbench {
  private correctionsKey = '';
  private correctionResults: CorrectionResult[] = [];
  private sourceResult: ApplyReport['sources'] = { shops: 0, sourceItems: 0, missing: 0 };
  private matchCache = new Map<string, number[]>();
  private state = new Map<ContentType, TypeState>();
  private hiddenByKind = new Map<HiddenKind, Set<number>>();
  private questPre: [number, number][] | null = null;

  constructor(private readonly sql: Sqlite) {}

  /** Apply the draft: corrections first (only when they changed), then rules. */
  setDraft(file: RulesFile): DraftResult {
    const started = performance.now();
    const key = JSON.stringify([file.corrections, file.shops ?? [], file.sources ?? []]);
    if (key !== this.correctionsKey) {
      this.sql.transaction(() => {
        revertCorrections(this.sql);
        this.correctionResults = applyCorrections(this.sql, file.corrections);
        this.sourceResult = writeSources(this.sql, file);
      });
      this.correctionsKey = key;
      this.matchCache.clear();
    }
    const vis = computeVisibility(this.sql, file, this.matchCache);
    const hidden = this.sql.transaction(() => writeVisibility(this.sql, vis));
    this.hiddenByKind = new Map([...vis.hidden].map(([k, m]) => [k, new Set(m.keys())]));
    for (const type of CONTENT_TYPES) {
      const st: TypeState = { hide: new Map(), keep: new Map(), choices: new Map() };
      for (const rule of file.rules) {
        if (!rule.enabled || rule.type !== type) continue;
        const ids =
          this.matchCache.get(JSON.stringify([rule.type, rule.match, rule.conditions])) ?? [];
        const into = rule.action === 'keep' ? st.keep : st.hide;
        for (const id of ids) {
          const list = into.get(id);
          if (list) list.push(rule.id);
          else into.set(id, [rule.id]);
        }
      }
      for (const c of file.choices) if (c.type === type) st.choices.set(c.id, c.decision);
      this.state.set(type, st);
    }
    return {
      corrections: this.correctionResults,
      sources: this.sourceResult,
      hidden,
      ms: performance.now() - started,
    };
  }

  /**
   * What saving would change compared with the last saved file: entries that
   * become hidden or come back, per kind. Leaves the workbench on the draft.
   */
  compare(saved: RulesFile, draft: RulesFile) {
    this.setDraft(saved);
    const before = new Map([...this.hiddenByKind].map(([k, v]) => [k, new Set(v)]));
    const result = this.setDraft(draft);
    // Equips and weapons hide under one kind; split them so the summary can name each.
    const weapons = new Set(
      this.sql
        .selectObjects<{ id: number }>('SELECT id FROM main.equips WHERE equip_type IS NOT NULL')
        .map((r) => r.id),
    );
    const inType = (type: ContentType, ids: Iterable<number>) => {
      const all = [...ids];
      if (type === 'equip') return all.filter((id) => !weapons.has(id));
      if (type === 'weapon') return all.filter((id) => weapons.has(id));
      return all;
    };
    const changes = CONTENT_TYPES.map((type) => {
      const kind = CONTENT_TYPE_DEFS[type].hiddenKind;
      const was = new Set(inType(type, before.get(kind) ?? []));
      const now = new Set(inType(type, this.hiddenByKind.get(kind) ?? []));
      const newlyHidden = [...now].filter((id) => !was.has(id));
      const back = [...was].filter((id) => !now.has(id));
      return {
        type,
        hiddenTotal: now.size,
        newlyHidden: {
          count: newlyHidden.length,
          sample: this.names(type, newlyHidden.slice(0, 8)),
        },
        back: { count: back.length, sample: this.names(type, back.slice(0, 8)) },
      };
    });
    return { changes, dependents: this.dependentsOfHidden(), corrections: result.corrections };
  }

  decision(type: ContentType, id: number): EntryDecision {
    const st = this.state.get(type);
    const choice = st?.choices.get(id);
    const keep = st?.keep.get(id);
    const hide = st?.hide.get(id) ?? [];
    if (choice) {
      return {
        by: 'choice',
        hidden: choice === 'hide',
        overrides: choice === 'hide' ? (keep ?? []) : hide,
      };
    }
    if (keep) return { by: 'keepRule', hidden: false, rules: keep, overridden: hide };
    if (hide.length) return { by: 'hideRule', hidden: true, rules: hide };
    return { by: null, hidden: false };
  }

  isHidden(type: ContentType, id: number): boolean {
    return this.hiddenByKind.get(CONTENT_TYPE_DEFS[type].hiddenKind)?.has(id) ?? false;
  }

  private where(
    q: Pick<BrowseQuery, 'type' | 'search' | 'match' | 'conditions' | 'filters' | 'status'>,
  ) {
    const def = CONTENT_TYPE_DEFS[q.type];
    const parts: string[] = [];
    const params: (string | number)[] = [];
    if (def.base) parts.push(def.base);
    const s = q.search?.trim();
    if (s) {
      if (/^\d+$/.test(s)) {
        parts.push(`(t.id = ? OR ${nameSql(q.type)} LIKE ? ESCAPE '\\')`);
        params.push(Number(s), `%${escapeLikeLiteral(s)}%`);
      } else {
        parts.push(`${nameSql(q.type)} LIKE ? ESCAPE '\\'`);
        params.push(`%${escapeLikeLiteral(s)}%`);
      }
    }
    const compiled = q.conditions?.length
      ? compileConditions(q.type, q.match ?? 'all', q.conditions)
      : null;
    if (compiled) {
      parts.push(`(${compiled.sql})`);
      params.push(...compiled.params);
    }
    const fromFilters = q.filters ? filtersToConditions(q.type, q.filters) : [];
    const filtered = fromFilters.length ? compileConditions(q.type, 'all', fromFilters) : null;
    if (filtered) {
      parts.push(`(${filtered.sql})`);
      params.push(...filtered.params);
    }
    if (q.status && q.status !== 'all') {
      parts.push(
        `t.id ${q.status === 'hidden' ? '' : 'NOT '}IN (SELECT id FROM main.content_hidden WHERE kind = ?)`,
      );
      params.push(def.hiddenKind);
    }
    return { sql: parts.length ? `WHERE ${parts.join(' AND ')}` : '', params };
  }

  browse(q: BrowseQuery): { rows: BrowseRow[]; total: number } {
    const def = CONTENT_TYPE_DEFS[q.type];
    const w = this.where(q);
    const total = Number(
      this.sql.selectValue(`SELECT COUNT(*) FROM main.${def.table} t ${w.sql}`, bind(w.params)) ??
        0,
    );
    const cols = BROWSE_COLUMNS[q.type];
    const colSql = cols.map((c) => `${columnSql(q.type, c.id)} AS "${c.id}"`).join(', ');
    const sortSql =
      q.sort && (q.sort.field === 'name' ? nameSql(q.type) : columnSql(q.type, q.sort.field));
    const order = sortSql
      ? `${sortSql} ${q.sort!.dir === 'desc' ? 'DESC' : 'ASC'} NULLS LAST, t.id`
      : 't.id';
    const limit = Math.min(Math.max(q.limit ?? 50, 1), 500);
    const offset = Math.max(q.offset ?? 0, 0);
    const rows = this.sql
      .selectObjects<Record<string, string | number | null> & { id: number; name: string }>(
        `SELECT t.id AS id, ${nameSql(q.type)} AS name, ${colSql} FROM main.${def.table} t ${w.sql}
         ORDER BY ${order} LIMIT ? OFFSET ?`,
        [...w.params, limit, offset],
      )
      .map((r) => {
        const out: BrowseRow = {
          id: r.id,
          name: r.name,
          cols: Object.fromEntries(cols.map((c) => [c.id, r[c.id] ?? null])),
          decision: this.decision(q.type, r.id),
        };
        if (q.type === 'quest' && !this.isHidden('quest', r.id)) {
          out.needsHidden = this.hiddenPrereqs(r.id).length > 0;
        }
        return out;
      });
    return { rows, total };
  }

  /** Every id matching a browse query, for "select all" and "hide these". */
  browseIds(q: BrowseQuery): number[] {
    const def = CONTENT_TYPE_DEFS[q.type];
    const w = this.where(q);
    return this.sql
      .selectObjects<{
        id: number;
      }>(`SELECT t.id AS id FROM main.${def.table} t ${w.sql}`, bind(w.params))
      .map((r) => r.id);
  }

  private prereqs(): [number, number][] {
    this.questPre ??= this.sql
      .selectObjects<{
        q: number;
        p: number;
      }>(
        "SELECT quest_id AS q, target_id AS p FROM main.quest_requirements WHERE kind = 'questPre'",
      )
      .map((r) => [r.q, r.p]);
    return this.questPre;
  }

  hiddenPrereqs(questId: number): number[] {
    const hidden = this.hiddenByKind.get('quest');
    if (!hidden?.size) return [];
    return this.prereqs()
      .filter(([q, p]) => q === questId && hidden.has(p))
      .map(([, p]) => p);
  }

  /** Visible quests that need a hidden one. */
  dependentsOfHidden(): { id: number; name: string; needs: number[] }[] {
    const hidden = this.hiddenByKind.get('quest') ?? new Set<number>();
    const by = new Map<number, number[]>();
    for (const [q, p] of this.prereqs()) {
      if (hidden.has(p) && !hidden.has(q)) by.set(q, [...(by.get(q) ?? []), p]);
    }
    return this.names('quest', [...by.keys()]).map((r) => ({ ...r, needs: by.get(r.id)! }));
  }

  names(type: ContentType, ids: number[]): { id: number; name: string }[] {
    if (!ids.length) return [];
    const def = CONTENT_TYPE_DEFS[type];
    const out: { id: number; name: string }[] = [];
    for (let i = 0; i < ids.length; i += 500) {
      const chunk = ids.slice(i, i + 500);
      out.push(
        ...this.sql.selectObjects<{ id: number; name: string }>(
          `SELECT t.id AS id, ${nameSql(type)} AS name FROM main.${def.table} t WHERE t.id IN (${chunk.map(() => '?').join(',')})`,
          chunk,
        ),
      );
    }
    const order = new Map(ids.map((id, i) => [id, i]));
    return out.sort((a, b) => order.get(a.id)! - order.get(b.id)!);
  }

  /** Rows each filter set leaves, in order. */
  countMany(
    type: ContentType,
    sets: readonly Record<string, ColumnFilter>[],
    status: BrowseQuery['status'] = 'all',
  ): number[] {
    const def = CONTENT_TYPE_DEFS[type];
    return sets.map((filters) => {
      const w = this.where({ type, filters, status });
      return Number(
        this.sql.selectValue(`SELECT COUNT(*) FROM main.${def.table} t ${w.sql}`, bind(w.params)) ??
          0,
      );
    });
  }

  /** A number field's spread under the given filters, in equal-width bins. */
  histogram(
    type: ContentType,
    fieldId: string,
    filters: Record<string, ColumnFilter>,
    bins = 14,
    status: BrowseQuery['status'] = 'all',
  ): ColumnHistogram | null {
    const field = findField(type, fieldId);
    if (!field || field.kind !== 'number') return null;
    const def = CONTENT_TYPE_DEFS[type];
    const w = this.where({ type, filters, status });
    const values = this.sql
      .selectObjects<{ v: number | null }>(
        `SELECT (${field.sql}) AS v FROM main.${def.table} t ${w.sql}`,
        bind(w.params),
      )
      .map((r) => r.v)
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    if (values.length === 0) return null;
    let min = Infinity;
    let max = -Infinity;
    for (const v of values) {
      if (v < min) min = v;
      if (v > max) max = v;
    }
    const integral = values.every(Number.isInteger);
    const span = max - min;
    const raw = span === 0 ? 1 : span / bins;
    const binWidth = integral ? Math.max(1, Math.ceil(raw)) : raw;
    const count = span === 0 ? 1 : Math.min(bins, Math.floor(span / binWidth) + 1);
    const out = Array<number>(count).fill(0);
    for (const v of values) out[Math.min(count - 1, Math.floor((v - min) / binWidth))]! += 1;
    return { min, max, binWidth, bins: out };
  }

  /** The values a choice field takes in this dataset, most common first. */
  choiceValues(type: ContentType, fieldId: string): string[] {
    const field = findField(type, fieldId);
    if (!field?.choices) return [];
    const def = CONTENT_TYPE_DEFS[type];
    return this.sql
      .selectObjects<{ v: string }>(
        `SELECT (${field.sql}) AS v, COUNT(*) AS n FROM main.${def.table} t
         ${def.base ? `WHERE ${def.base}` : ''}
         GROUP BY v HAVING v IS NOT NULL AND v <> '' ORDER BY n DESC, v LIMIT 200`,
      )
      .map((r) => String(r.v));
  }

  /** One editable field's current value for many entries, for editing them together. */
  editValues(
    type: ContentType,
    ids: number[],
    fieldId: string,
  ): { id: number; name: string; value: string | number | null }[] {
    const field = EDIT_FIELDS[type].find((f) => f.id === fieldId);
    if (!field || ids.length === 0) return [];
    const def = CONTENT_TYPE_DEFS[type];
    const out: { id: number; name: string; value: string | number | null }[] = [];
    for (let i = 0; i < ids.length; i += 500) {
      const chunk = ids.slice(i, i + 500);
      out.push(
        ...this.sql.selectObjects<{ id: number; name: string; value: string | number | null }>(
          `SELECT t.id, ${nameSql(type)} AS name, t.${field.column} AS value FROM main.${def.table} t
           WHERE t.id IN (${chunk.map(() => '?').join(',')})${def.base ? ` AND ${def.base}` : ''}`,
          chunk,
        ),
      );
    }
    return out;
  }

  /** Values already used in an editable choice field, most used first. */
  editChoices(type: ContentType, fieldId: string): string[] {
    const field = EDIT_FIELDS[type].find((f) => f.id === fieldId);
    if (field?.kind !== 'choice') return [];
    const def = CONTENT_TYPE_DEFS[type];
    return this.sql
      .selectObjects<{ v: string }>(
        `SELECT t.${field.column} AS v, COUNT(*) AS n FROM main.${def.table} t
         ${def.base ? `WHERE ${def.base}` : ''}
         GROUP BY v HAVING v IS NOT NULL AND v <> '' ORDER BY n DESC, v LIMIT 500`,
      )
      .map((r) => String(r.v));
  }

  ruleMatches(rule: Pick<ContentRule, 'type' | 'match' | 'conditions'>): number[] {
    const key = JSON.stringify([rule.type, rule.match, rule.conditions]);
    const cached = this.matchCache.get(key);
    if (cached) return cached;
    const where = compileConditions(rule.type, rule.match, rule.conditions);
    if (!where) return [];
    const def = CONTENT_TYPE_DEFS[rule.type];
    const ids = this.sql
      .selectObjects<{
        id: number;
      }>(
        `SELECT t.id AS id FROM main.${def.table} t WHERE ${def.base ? `(${def.base}) AND ` : ''}(${where.sql})`,
        bind(where.params),
      )
      .map((r) => r.id);
    this.matchCache.set(key, ids);
    return ids;
  }

  /** What the rule editor shows under the rule: count, a page of matches and cautions. */
  ruleView(
    rule: Pick<ContentRule, 'type' | 'match' | 'conditions' | 'action'>,
    opts: { search?: string; onlyIds?: number[]; limit?: number } = {},
  ) {
    const started = performance.now();
    const ids = this.ruleMatches(rule);
    const absence = rule.conditions.some((c) =>
      'group' in c
        ? c.conditions.some((x) => isAbsenceCondition(rule.type, x))
        : isAbsenceCondition(rule.type, c),
    );
    const matched = new Set(ids);
    const pool = opts.onlyIds ?? ids;
    let rows = this.names(rule.type, pool);
    const s = opts.search?.trim().toLowerCase();
    if (s) rows = rows.filter((r) => r.name?.toLowerCase().includes(s) || String(r.id) === s);
    // Quests other quests need sort first: hiding them breaks those chains.
    const neededOutside = new Map<number, number>();
    if (rule.type === 'quest' && rule.action === 'hide') {
      for (const [q, p] of this.prereqs()) {
        if (matched.has(p) && !matched.has(q))
          neededOutside.set(p, (neededOutside.get(p) ?? 0) + 1);
      }
      rows.sort((a, b) => (neededOutside.has(b.id) ? 1 : 0) - (neededOutside.has(a.id) ? 1 : 0));
    }
    let bosses: { id: number; name: string }[] = [];
    if (rule.type === 'mob' && absence && ids.length) {
      bosses = this.sql.selectObjects<{ id: number; name: string }>(
        `SELECT id, name FROM main.mobs t WHERE ${actsAsBossSql('t')} AND id IN (${ids.map(() => '?').join(',')}) ORDER BY level DESC`,
        ids,
      );
    }
    const limit = opts.limit ?? 60;
    return {
      count: ids.length,
      ids,
      total: rows.length,
      rows: rows.slice(0, limit).map((r) => ({
        ...r,
        neededByOutside: neededOutside.get(r.id) ?? 0,
        matches: matched.has(r.id),
        decision: this.decision(rule.type, r.id),
      })),
      absence,
      bosses: { count: bosses.length, names: bosses.slice(0, 3).map((b) => b.name) },
      ms: performance.now() - started,
    };
  }

  search(type: ContentType, q: string, limit = 8): LinkRow[] {
    return this.browse({ type, search: q, limit, sort: { field: 'name', dir: 'asc' } }).rows.map(
      (r) => ({
        id: r.id,
        name: r.name,
        type,
      }),
    );
  }

  private linkRows(sql: string, params: number[], type: ContentType): LinkRow[] {
    return this.sql
      .selectObjects<{
        id: number;
        name: string;
        unknown?: number;
        amount?: number | null;
      }>(sql, params)
      .map((r) => ({
        id: r.id,
        name: r.name,
        type,
        ...(r.unknown ? { spawnUnknown: true } : {}),
        ...(r.amount !== undefined ? { amount: r.amount } : {}),
      }));
  }

  entry(type: ContentType, id: number): EntryDetail | null {
    const def = CONTENT_TYPE_DEFS[type];
    const edits = EDIT_FIELDS[type];
    const editIds = new Set(edits.map((f) => f.id));
    const facts = CONTENT_FIELDS[type].filter((f) => !editIds.has(f.id));
    const row = this.sql.selectObject<Record<string, string | number | null>>(
      `SELECT ${nameSql(type)} AS __name,
         ${[
           ...edits.map((f) => `t.${f.column} AS "e:${f.id}"`),
           ...facts.map((f) => `${f.sql} AS "f:${f.id}"`),
         ].join(', ')}
       FROM main.${def.table} t WHERE t.id = ?${def.base ? ` AND ${def.base}` : ''}`,
      [id],
    );
    if (!row) return null;
    const fields: EntryField[] = edits.map((f) => {
      const value = row[`e:${f.id}`] ?? null;
      const display =
        f.ref && value != null ? this.names(f.ref, [Number(value)])[0]?.name : undefined;
      return { ...f, value, ...(display !== undefined ? { display } : {}) };
    });
    if (type === 'mob') {
      const boss = fields.find((f) => f.id === 'boss')!;
      const acts = Number(
        this.sql.selectValue(`SELECT ${actsAsBossSql('t')} FROM main.mobs t WHERE t.id = ?`, [id]),
      );
      if (acts !== Number(boss.value)) {
        boss.shown = acts;
        boss.why =
          'The game files flag it as a boss, but groups of it respawn quickly like field mobs, so the site treats it as ordinary. Correct it to settle it.';
      }
    }
    const hiddenNeeds =
      type === 'quest'
        ? this.names('quest', this.hiddenPrereqs(id)).map((r) => ({ ...r, type }))
        : [];
    return {
      type,
      id,
      name: String(row.__name ?? ''),
      fields,
      facts: facts.map((f) => ({
        field: f.id,
        label: f.label,
        kind: f.kind,
        value: row[`f:${f.id}`] ?? null,
      })),
      links: this.markOrigins(this.entryLinks(type, id), id),
      suggestions:
        type === 'item' || type === 'equip' || type === 'weapon' ? this.dropHints(id) : [],
      decision: this.decision(type, id),
      hiddenNeeds,
    };
  }

  private itemRows(sql: string, id: number): LinkRow[] {
    return [
      ...this.linkRows(sql.replaceAll('{t}', 'items'), [id], 'item'),
      ...this.linkRows(sql.replaceAll('{t}', 'equips'), [id], 'equip'),
    ];
  }

  private entryLinks(type: ContentType, id: number): EntryLinks[] {
    const mapName = "COALESCE(NULLIF(p.name, ''), 'Unnamed map ' || p.id)";
    const quests = (where: string, amount = 'NULL') =>
      this.linkRows(
        `SELECT q.id, q.name, ${amount} AS amount FROM main.quest_requirements r
         JOIN main.quests q ON q.id = r.quest_id WHERE ${where} ORDER BY q.name`,
        [id],
        'quest',
      );
    switch (type) {
      case 'item':
      case 'equip':
      case 'weapon':
        return [
          {
            key: 'droppedBy',
            label: 'Dropped by',
            link: 'mobDrop',
            side: 'to',
            rows: this.linkRows(
              'SELECT m.id, m.name FROM main.mob_drops d JOIN main.mobs m ON m.id = d.mob_id WHERE d.item_id = ? ORDER BY m.name',
              [id],
              'mob',
            ),
          },
          {
            key: 'rewardedBy',
            label: 'Given by',
            link: 'questReward',
            side: 'to',
            amounts: true,
            rows: this.linkRows(
              `SELECT q.id, q.name, w.amount FROM main.quest_rewards w JOIN main.quests q ON q.id = w.quest_id
               WHERE w.kind = 'item' AND w.target_id = ? AND COALESCE(w.amount, 1) > 0 ORDER BY q.name`,
              [id],
              'quest',
            ),
          },
          {
            key: 'neededBy',
            label: 'Needed by',
            link: 'questItem',
            side: 'to',
            amounts: true,
            rows: quests(
              "r.kind = 'item' AND r.target_id = ? AND COALESCE(r.amount, 1) > 0",
              'r.amount',
            ),
          },
        ];
      case 'mob':
        return [
          {
            key: 'maps',
            label: 'Appears on',
            link: 'mobMap',
            side: 'from',
            rows: this.linkRows(
              `SELECT p.id, ${mapName} AS name, (mm.count IS NULL) AS unknown
               FROM main.map_mobs mm JOIN main.maps p ON p.id = mm.map_id WHERE mm.mob_id = ? ORDER BY p.name`,
              [id],
              'map',
            ),
          },
          {
            key: 'drops',
            label: 'Drops',
            link: 'mobDrop',
            side: 'from',
            rows: this.itemRows(
              'SELECT i.id, i.name FROM main.mob_drops d JOIN main.{t} i ON i.id = d.item_id WHERE d.mob_id = ? ORDER BY i.name',
              id,
            ),
          },
          {
            key: 'questKills',
            label: 'Quests that ask you to defeat it',
            link: 'questMob',
            side: 'to',
            amounts: true,
            rows: quests("r.kind = 'mob' AND r.target_id = ?", 'r.amount'),
          },
        ];
      case 'map':
        return [
          {
            key: 'mobs',
            label: 'Mobs',
            link: 'mobMap',
            side: 'to',
            rows: this.linkRows(
              `SELECT DISTINCT m.id, m.name, (mm.count IS NULL) AS unknown FROM main.map_mobs mm
               JOIN main.mobs m ON m.id = mm.mob_id WHERE mm.map_id = ? ORDER BY m.name`,
              [id],
              'mob',
            ),
          },
          {
            key: 'npcs',
            label: 'NPCs',
            link: 'npcMap',
            side: 'to',
            rows: this.linkRows(
              'SELECT DISTINCT n.id, n.name FROM main.map_npcs mn JOIN main.npcs n ON n.id = mn.npc_id WHERE mn.map_id = ? ORDER BY n.name',
              [id],
              'npc',
            ),
          },
        ];
      case 'npc':
        return [
          {
            key: 'maps',
            label: 'Appears on',
            link: 'npcMap',
            side: 'from',
            rows: this.linkRows(
              `SELECT DISTINCT p.id, ${mapName} AS name
               FROM main.map_npcs mn JOIN main.maps p ON p.id = mn.map_id WHERE mn.npc_id = ? ORDER BY p.name`,
              [id],
              'map',
            ),
          },
          {
            key: 'starts',
            label: 'Starts quests',
            refField: 'startNpc',
            rows: this.linkRows(
              'SELECT q.id, q.name FROM main.quests q WHERE q.start_npc_id = ? ORDER BY q.name',
              [id],
              'quest',
            ),
          },
          {
            key: 'ends',
            label: 'Ends quests',
            refField: 'endNpc',
            rows: this.linkRows(
              'SELECT q.id, q.name FROM main.quests q WHERE q.end_npc_id = ? ORDER BY q.name',
              [id],
              'quest',
            ),
          },
        ];
      case 'quest': {
        const req = (kind: string) =>
          `SELECT t.id, t.name, r.amount FROM main.quest_requirements r JOIN main.{t} t ON t.id = r.target_id
           WHERE r.quest_id = ? AND r.kind = '${kind}' ORDER BY t.name`;
        return [
          {
            key: 'rewards',
            label: 'Rewards',
            link: 'questReward',
            side: 'from',
            amounts: true,
            rows: this.itemRows(
              `SELECT t.id, t.name, w.amount FROM main.quest_rewards w JOIN main.{t} t ON t.id = w.target_id
               WHERE w.quest_id = ? AND w.kind = 'item' ORDER BY w.idx`,
              id,
            ),
          },
          {
            key: 'bring',
            label: 'Items to bring',
            link: 'questItem',
            side: 'from',
            amounts: true,
            rows: this.itemRows(req('item'), id),
          },
          {
            key: 'defeat',
            label: 'Mobs to defeat',
            link: 'questMob',
            side: 'from',
            amounts: true,
            rows: this.linkRows(req('mob').replaceAll('{t}', 'mobs'), [id], 'mob'),
          },
          {
            key: 'needs',
            label: 'Needs',
            link: 'questPre',
            side: 'from',
            rows: this.linkRows(req('questPre').replaceAll('{t}', 'quests'), [id], 'quest'),
          },
          {
            key: 'neededBy',
            label: 'Needed by',
            link: 'questPre',
            side: 'to',
            rows: quests("r.kind = 'questPre' AND r.target_id = ?"),
          },
        ];
      }
    }
  }

  private markOrigins(links: EntryLinks[], id: number): EntryLinks[] {
    for (const sec of links) {
      if (!sec.link || !sec.side) continue;
      const lt = LINK_TABLES[sec.link];
      for (const row of sec.rows) {
        const [from, to] = sec.side === 'from' ? [id, row.id] : [row.id, id];
        const ops = new Set(
          this.sql
            .selectObjects<{ op: string }>(
              `SELECT op FROM main.content_link_edits WHERE table_name = ?
               AND json_extract(row_json, '$.${lt.fromCol}') = ? AND json_extract(row_json, '$.${lt.toCol}') = ?
               AND COALESCE(json_extract(row_json, '$.kind'), '') = ?`,
              [lt.table, from, to, lt.fixed?.kind ?? ''],
            )
            .map((r) => r.op),
        );
        if (ops.has('add')) row.origin = ops.has('remove') ? 'changed' : 'added';
      }
    }
    return links;
  }

  private dropHints(id: number): EntryDetail['suggestions'] {
    const droppers = new Set(
      this.sql
        .selectObjects<{
          id: number;
        }>('SELECT mob_id AS id FROM main.mob_drops WHERE item_id = ?', [id])
        .map((r) => r.id),
    );
    return this.sql
      .selectObjects<{ qid: number; qname: string; mid: number; mname: string }>(
        `SELECT DISTINCT q.id AS qid, q.name AS qname, m.id AS mid, m.name AS mname
         FROM main.quest_requirements ri
         JOIN main.quest_requirements rm ON rm.quest_id = ri.quest_id AND rm.kind = 'mob'
         JOIN main.quests q ON q.id = ri.quest_id JOIN main.mobs m ON m.id = rm.target_id
         WHERE ri.kind = 'item' AND ri.target_id = ? LIMIT 6`,
        [id],
      )
      .filter((s) => !droppers.has(s.mid))
      .map((s) => ({ questId: s.qid, questName: s.qname, mobId: s.mid, mobName: s.mname }));
  }

  /** Read a pasted table and check each row before anything is added. */
  resolveRows(kind: PasteKind, text: string): PasteRow[] {
    const cols = PASTE_COLUMNS[kind];
    const out: PasteRow[] = [];
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length && out.length < 2000; i++) {
      const line = lines[i]!.trim();
      if (!line) continue;
      // Spreadsheets paste tabs; only without them do commas split, so "1,200" survives.
      const parts = line
        .split(line.includes('\t') ? /\t/ : /,(?=(?:[^"]*"[^"]*")*[^"]*$)|\s{2,}/)
        .map((p) => p.trim().replace(/^"|"$/g, ''))
        .filter(Boolean);
      const row: PasteRow = { line: i + 1, hits: [], status: 'unreadable', problem: NEEDS[kind] };
      out.push(row);
      if (parts.length < cols.length) continue;
      let missing: string | undefined;
      for (const [c, col] of cols.entries()) {
        const found = this.resolve(col.types, parts[c]!);
        if (found.hit) row.hits.push(found.hit);
        else {
          const close = found.close?.length ? ` Close: ${found.close.join(', ')}.` : '';
          missing = `No ${col.label} named “${parts[c]}”.${close}`;
          break;
        }
      }
      if (missing) {
        row.status = 'notFound';
        row.problem = missing;
        continue;
      }
      const extra = parts[cols.length];
      if (extra !== undefined && kind === 'shop') {
        const price = this.readPrice(extra);
        if (!price) {
          row.status = 'notFound';
          row.problem = `Can’t read the price “${extra}”. Use mesos, or a number and an item.`;
          continue;
        }
        row.price = price;
      }
      if (extra !== undefined && kind === 'source') {
        const n = Number(extra.replace('%', '').trim());
        if (!Number.isFinite(n) || n < 0 || n > 100) {
          row.status = 'notFound';
          row.problem = `Can’t read the chance “${extra}”. Use a percent from 0 to 100.`;
          continue;
        }
        row.chance = n;
      }
      delete row.problem;
      row.status = 'ready';
      if (kind === 'drops') {
        const [mob, item] = row.hits;
        const present =
          this.sql.selectValue('SELECT 1 FROM main.mob_drops WHERE mob_id = ? AND item_id = ?', [
            mob!.id,
            item!.id,
          ]) != null;
        if (present) row.status = 'already';
      }
    }
    return out;
  }

  private readPrice(text: string): Price | null {
    const mesos = /^([\d,]+)\s*(mesos?)?$/i.exec(text);
    if (mesos) return { mesos: Number(mesos[1]!.replace(/,/g, '')) };
    const m = /^(\d+)\s*[x×]?\s+(.+)$/i.exec(text) ?? /^(.+?)\s+[x×]\s*(\d+)$/i.exec(text);
    if (!m) return null;
    const [amount, name] = /^\d+$/.test(m[1]!) ? [Number(m[1]), m[2]!] : [Number(m[2]), m[1]!];
    const hit = this.resolve(['item', 'equip', 'weapon'], name.trim()).hit;
    return hit && amount > 0 ? { item: { id: hit.id, name: hit.name }, amount } : null;
  }

  private resolve(types: ContentType[], text: string): { hit?: LinkRow; close?: string[] } {
    for (const type of types) {
      const def = CONTENT_TYPE_DEFS[type];
      const base = def.base ? ` AND ${def.base}` : '';
      const r = /^\d+$/.test(text)
        ? this.sql.selectObject<{ id: number; name: string }>(
            `SELECT t.id, t.name FROM main.${def.table} t WHERE t.id = ?${base}`,
            [Number(text)],
          )
        : this.sql.selectObject<{ id: number; name: string }>(
            `SELECT t.id, t.name FROM main.${def.table} t WHERE LOWER(t.name) = LOWER(?)${base} ORDER BY t.id LIMIT 1`,
            [text],
          );
      if (r) return { hit: { id: r.id, name: r.name, type } };
    }
    const close: string[] = [];
    for (const type of types) {
      const def = CONTENT_TYPE_DEFS[type];
      close.push(
        ...this.sql
          .selectObjects<{
            name: string;
          }>(
            `SELECT DISTINCT t.name FROM main.${def.table} t WHERE t.name LIKE ? ESCAPE '\\'${def.base ? ` AND ${def.base}` : ''} LIMIT 3`,
            [`%${escapeLikeLiteral(text)}%`],
          )
          .map((r) => r.name),
      );
    }
    return { close: [...new Set(close)].slice(0, 3) };
  }
}
