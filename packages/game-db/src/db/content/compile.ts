import { escapeLikeLiteral } from '../queries/shared/filters';
import { CONTENT_TYPE_DEFS, findField, type ContentField, type ContentType } from './fields';
import { NON_LATIN_FN } from './nonLatin';
import type { Condition, ConditionGroup, ConditionOp } from './rulesFile';

export interface CompiledWhere {
  sql: string;
  params: (string | number)[];
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const OPS_BY_KIND: Record<ContentField['kind'], readonly ConditionOp[]> = {
  text: ['contains', 'notContains', 'startsWith', 'endsWith', 'equals', 'nonLatin', 'latinOnly'],
  number: ['gte', 'lte', 'eq', 'gt', 'lt'],
  date: ['before', 'after', 'set', 'unset'],
  bool: ['yes', 'no'],
};

export function opsForField(field: ContentField): readonly ConditionOp[] {
  return OPS_BY_KIND[field.kind];
}

export function needsValue(op: ConditionOp): boolean {
  return !['nonLatin', 'latinOnly', 'set', 'unset', 'yes', 'no'].includes(op);
}

/**
 * True when the condition can be evaluated. Half-typed conditions are skipped
 * rather than matching nothing, so a rule keeps its count while being edited.
 */
export function isComplete(type: ContentType, c: Condition): boolean {
  const field = findField(type, c.field);
  if (!field || !OPS_BY_KIND[field.kind].includes(c.op)) return false;
  if (!needsValue(c.op)) return true;
  if (c.value === undefined || c.value === '') return false;
  if (field.kind === 'number') return Number.isFinite(Number(c.value));
  if (field.kind === 'date') return DATE_RE.test(String(c.value));
  return true;
}

function compileCondition(type: ContentType, c: Condition): CompiledWhere {
  const field = findField(type, c.field)!;
  const e = field.sql;
  switch (c.op) {
    case 'contains':
      return {
        sql: `(${e}) LIKE ? ESCAPE '\\'`,
        params: [`%${escapeLikeLiteral(String(c.value))}%`],
      };
    case 'notContains':
      return {
        sql: `COALESCE((${e}) NOT LIKE ? ESCAPE '\\', 1)`,
        params: [`%${escapeLikeLiteral(String(c.value))}%`],
      };
    case 'startsWith':
      return {
        sql: `(${e}) LIKE ? ESCAPE '\\'`,
        params: [`${escapeLikeLiteral(String(c.value))}%`],
      };
    case 'endsWith':
      return {
        sql: `(${e}) LIKE ? ESCAPE '\\'`,
        params: [`%${escapeLikeLiteral(String(c.value))}`],
      };
    case 'equals':
      return { sql: `LOWER(${e}) = LOWER(?)`, params: [String(c.value)] };
    case 'nonLatin':
      return { sql: `${NON_LATIN_FN}(${e}) = 1`, params: [] };
    case 'latinOnly':
      return { sql: `(COALESCE(${e}, '') <> '' AND ${NON_LATIN_FN}(${e}) = 0)`, params: [] };
    case 'gte':
      return { sql: `(${e}) >= ?`, params: [Number(c.value)] };
    case 'lte':
      return { sql: `(${e}) <= ?`, params: [Number(c.value)] };
    case 'eq':
      return { sql: `(${e}) = ?`, params: [Number(c.value)] };
    case 'gt':
      return { sql: `(${e}) > ?`, params: [Number(c.value)] };
    case 'lt':
      return { sql: `(${e}) < ?`, params: [Number(c.value)] };
    case 'before':
      return { sql: `substr(${e}, 1, 10) < ?`, params: [String(c.value)] };
    case 'after':
      return { sql: `substr(${e}, 1, 10) > ?`, params: [String(c.value)] };
    case 'set':
      return { sql: `COALESCE(${e}, '') <> ''`, params: [] };
    case 'unset':
      return { sql: `COALESCE(${e}, '') = ''`, params: [] };
    case 'yes':
      return { sql: `COALESCE(${e}, 0) = 1`, params: [] };
    case 'no':
      return { sql: `COALESCE(${e}, 0) = 0`, params: [] };
  }
}

function join(parts: CompiledWhere[], mode: 'all' | 'any'): CompiledWhere {
  return {
    sql: parts.map((p) => `(${p.sql})`).join(mode === 'all' ? ' AND ' : ' OR '),
    params: parts.flatMap((p) => p.params),
  };
}

/**
 * Compile a rule's conditions to a WHERE clause over alias `t`. Returns null
 * when nothing is complete, so an empty rule matches nothing.
 */
export function compileConditions(
  type: ContentType,
  match: 'all' | 'any',
  conditions: (Condition | ConditionGroup)[],
): CompiledWhere | null {
  const parts: CompiledWhere[] = [];
  for (const item of conditions) {
    if ('group' in item) {
      const inner = item.conditions
        .filter((c) => isComplete(type, c))
        .map((c) => compileCondition(type, c));
      if (inner.length) parts.push(join(inner, item.group));
    } else if (isComplete(type, item)) {
      parts.push(compileCondition(type, item));
    }
  }
  return parts.length ? join(parts, match) : null;
}

/** SELECT the ids of one type matching the conditions, against the real tables. */
export function compileMatchQuery(
  type: ContentType,
  match: 'all' | 'any',
  conditions: (Condition | ConditionGroup)[],
): CompiledWhere | null {
  const where = compileConditions(type, match, conditions);
  if (!where) return null;
  const def = CONTENT_TYPE_DEFS[type];
  const base = def.base ? `(${def.base}) AND ` : '';
  return {
    sql: `SELECT t.id AS id FROM main.${def.table} t WHERE ${base}(${where.sql})`,
    params: where.params,
  };
}

export function isAbsenceCondition(type: ContentType, c: Condition): boolean {
  const field = findField(type, c.field);
  if (!field?.absence || !isComplete(type, c)) return false;
  if (field.kind === 'bool') return field.absence === 'no' && c.op === 'no';
  const n = Number(c.value);
  return (c.op === 'eq' && n === 0) || (c.op === 'lt' && n <= 1) || (c.op === 'lte' && n === 0);
}
