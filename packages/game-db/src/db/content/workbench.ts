import type { ColumnFilter, ColumnHistogram } from '@scrolled/list-filters';
import type { Sqlite } from '../sqlite';
import { escapeLikeLiteral } from '../queries/shared/filters';
import {
  applyCorrections,
  computeVisibility,
  revertCorrections,
  writeVisibility,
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
import type { Condition, ConditionGroup, ContentRule, RulesFile } from './rulesFile';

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
  hidden: Record<HiddenKind, number>;
  ms: number;
}

export interface LinkRow {
  id: number;
  name: string;
  type: ContentType;
  spawnUnknown?: boolean;
}

export interface EntryDetail {
  type: ContentType;
  id: number;
  name: string;
  values: {
    field: string;
    label: string;
    kind: string;
    value: string | number | null;
    correctable: boolean;
  }[];
  links: {
    key: string;
    label: string;
    link?: 'mobDrop' | 'mobMap' | 'npcMap';
    side?: 'from' | 'to';
    rows: LinkRow[];
  }[];
  suggestions: { questId: number; questName: string; mobId: number; mobName: string }[];
  decision: EntryDecision;
  hiddenNeeds: LinkRow[];
}

export interface PasteRow {
  line: number;
  mobText: string;
  itemText: string;
  mob?: LinkRow;
  item?: LinkRow;
  status: 'ready' | 'already' | 'noMob' | 'noItem' | 'unreadable';
  close?: string[];
}

export class ContentWorkbench {
  private correctionsKey = '';
  private correctionResults: CorrectionResult[] = [];
  private matchCache = new Map<string, number[]>();
  private state = new Map<ContentType, TypeState>();
  private hiddenByKind = new Map<HiddenKind, Set<number>>();
  private questPre: [number, number][] | null = null;

  constructor(private readonly sql: Sqlite) {}

  /** Apply the draft: corrections first (only when they changed), then rules. */
  setDraft(file: RulesFile): DraftResult {
    const started = performance.now();
    const key = JSON.stringify(file.corrections);
    if (key !== this.correctionsKey) {
      this.sql.transaction(() => {
        revertCorrections(this.sql);
        this.correctionResults = applyCorrections(this.sql, file.corrections);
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
    return { corrections: this.correctionResults, hidden, ms: performance.now() - started };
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
        `SELECT id, name FROM main.mobs WHERE is_boss = 1 AND id IN (${ids.map(() => '?').join(',')}) ORDER BY level DESC`,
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
      .selectObjects<{ id: number; name: string; unknown?: number }>(sql, params)
      .map((r) => ({ id: r.id, name: r.name, type, ...(r.unknown ? { spawnUnknown: true } : {}) }));
  }

  entry(type: ContentType, id: number): EntryDetail | null {
    const def = CONTENT_TYPE_DEFS[type];
    const fields = CONTENT_FIELDS[type];
    const row = this.sql.selectObject<Record<string, string | number | null>>(
      `SELECT ${nameSql(type)} AS __name, ${fields.map((f) => `${f.sql} AS "${f.id}"`).join(', ')}
       FROM main.${def.table} t WHERE t.id = ?${def.base ? ` AND ${def.base}` : ''}`,
      [id],
    );
    if (!row) return null;
    const links: EntryDetail['links'] = [];
    const suggestions: EntryDetail['suggestions'] = [];
    if (type === 'item' || type === 'equip' || type === 'weapon') {
      const droppers = this.linkRows(
        'SELECT m.id, m.name FROM main.mob_drops d JOIN main.mobs m ON m.id = d.mob_id WHERE d.item_id = ? ORDER BY m.name',
        [id],
        'mob',
      );
      links.push({
        key: 'droppedBy',
        label: 'Dropped by',
        link: 'mobDrop',
        side: 'to',
        rows: droppers,
      });
      const needed = this.linkRows(
        `SELECT DISTINCT q.id, q.name FROM main.quest_requirements r JOIN main.quests q ON q.id = r.quest_id
         WHERE r.kind = 'item' AND r.target_id = ? AND COALESCE(r.amount, 1) > 0 ORDER BY q.name`,
        [id],
        'quest',
      );
      links.push({ key: 'neededBy', label: 'Needed by', rows: needed });
      links.push({
        key: 'rewardedBy',
        label: 'Given by',
        rows: this.linkRows(
          `SELECT DISTINCT q.id, q.name FROM main.quest_rewards w JOIN main.quests q ON q.id = w.quest_id
           WHERE w.kind = 'item' AND w.target_id = ? AND COALESCE(w.amount, 1) > 0 ORDER BY q.name`,
          [id],
          'quest',
        ),
      });
      const dropperIds = new Set(droppers.map((d) => d.id));
      for (const s of this.sql.selectObjects<{
        qid: number;
        qname: string;
        mid: number;
        mname: string;
      }>(
        `SELECT DISTINCT q.id AS qid, q.name AS qname, m.id AS mid, m.name AS mname
         FROM main.quest_requirements ri
         JOIN main.quest_requirements rm ON rm.quest_id = ri.quest_id AND rm.kind = 'mob'
         JOIN main.quests q ON q.id = ri.quest_id JOIN main.mobs m ON m.id = rm.target_id
         WHERE ri.kind = 'item' AND ri.target_id = ? LIMIT 6`,
        [id],
      )) {
        if (!dropperIds.has(s.mid)) {
          suggestions.push({ questId: s.qid, questName: s.qname, mobId: s.mid, mobName: s.mname });
        }
      }
    }
    if (type === 'mob') {
      links.push({
        key: 'maps',
        label: 'Appears on',
        link: 'mobMap',
        side: 'from',
        rows: this.linkRows(
          `SELECT p.id, COALESCE(NULLIF(p.name, ''), 'Unnamed map ' || p.id) AS name, (mm.count IS NULL) AS unknown
           FROM main.map_mobs mm JOIN main.maps p ON p.id = mm.map_id WHERE mm.mob_id = ? ORDER BY p.name`,
          [id],
          'map',
        ),
      });
      links.push({
        key: 'drops',
        label: 'Drops',
        link: 'mobDrop',
        side: 'from',
        rows: [
          ...this.linkRows(
            'SELECT i.id, i.name FROM main.mob_drops d JOIN main.items i ON i.id = d.item_id WHERE d.mob_id = ? ORDER BY i.name',
            [id],
            'item',
          ),
          ...this.linkRows(
            `SELECT e.id, e.name FROM main.mob_drops d JOIN main.equips e ON e.id = d.item_id WHERE d.mob_id = ? ORDER BY e.name`,
            [id],
            'equip',
          ),
        ],
      });
    }
    if (type === 'map') {
      links.push({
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
      });
      links.push({
        key: 'npcs',
        label: 'NPCs',
        link: 'npcMap',
        side: 'to',
        rows: this.linkRows(
          'SELECT DISTINCT n.id, n.name FROM main.map_npcs mn JOIN main.npcs n ON n.id = mn.npc_id WHERE mn.map_id = ? ORDER BY n.name',
          [id],
          'npc',
        ),
      });
    }
    if (type === 'npc') {
      links.push({
        key: 'maps',
        label: 'Appears on',
        link: 'npcMap',
        side: 'from',
        rows: this.linkRows(
          `SELECT DISTINCT p.id, COALESCE(NULLIF(p.name, ''), 'Unnamed map ' || p.id) AS name
           FROM main.map_npcs mn JOIN main.maps p ON p.id = mn.map_id WHERE mn.npc_id = ? ORDER BY p.name`,
          [id],
          'map',
        ),
      });
    }
    if (type === 'quest') {
      const pre = (sql: string) => this.linkRows(sql, [id], 'quest');
      links.push({
        key: 'needs',
        label: 'Needs',
        rows: pre(
          `SELECT q.id, q.name FROM main.quest_requirements r JOIN main.quests q ON q.id = r.target_id
           WHERE r.kind = 'questPre' AND r.quest_id = ?`,
        ),
      });
      links.push({
        key: 'neededBy',
        label: 'Needed by',
        rows: pre(
          `SELECT q.id, q.name FROM main.quest_requirements r JOIN main.quests q ON q.id = r.quest_id
           WHERE r.kind = 'questPre' AND r.target_id = ?`,
        ),
      });
    }
    const hiddenNeeds =
      type === 'quest'
        ? this.names('quest', this.hiddenPrereqs(id)).map((r) => ({ ...r, type }))
        : [];
    return {
      type,
      id,
      name: String(row.__name ?? ''),
      values: fields.map((f) => ({
        field: f.id,
        label: f.label,
        kind: f.kind,
        value: row[f.id] ?? null,
        correctable: !!f.column,
      })),
      links,
      suggestions,
      decision: this.decision(type, id),
      hiddenNeeds,
    };
  }

  /** Read a pasted table of mob and item pairs and check each row. */
  resolvePairs(text: string): PasteRow[] {
    const out: PasteRow[] = [];
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length && out.length < 2000; i++) {
      const line = lines[i]!.trim();
      if (!line) continue;
      const parts = line
        .split(/\t|,(?=(?:[^"]*"[^"]*")*[^"]*$)|\s{2,}/)
        .map((p) => p.trim().replace(/^"|"$/g, ''));
      const [mobText = '', itemText = ''] = parts.filter(Boolean);
      const row: PasteRow = { line: i + 1, mobText, itemText, status: 'unreadable' };
      out.push(row);
      if (!mobText || !itemText) continue;
      const mob = this.resolve(['mob'], mobText);
      const item = this.resolve(['item', 'equip', 'weapon'], itemText);
      row.mob = mob.hit;
      row.item = item.hit;
      if (!mob.hit) {
        row.status = 'noMob';
        row.close = mob.close;
      } else if (!item.hit) {
        row.status = 'noItem';
        row.close = item.close;
      } else {
        const present =
          this.sql.selectValue('SELECT 1 FROM main.mob_drops WHERE mob_id = ? AND item_id = ?', [
            mob.hit.id,
            item.hit.id,
          ]) != null;
        row.status = present ? 'already' : 'ready';
      }
    }
    return out;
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
