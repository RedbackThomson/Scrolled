import type { ColumnFilter, FilterableCol } from '@scrolled/list-filters';
import { CONTENT_FIELDS, findField, type ContentField, type ContentType } from './fields';
import type { Condition, ConditionGroup } from './rulesFile';

/**
 * The one mapping between list filters and rule conditions. Admin lists filter
 * through it and "hide things like this" turns the same filters into a rule,
 * so a filter and the rule made from it always run the same SQL.
 */

type Item = Condition | ConditionGroup;

/** Suffix of the column that filters a text field by alphabet. */
export const LETTERS = ':letters';

const DATE_SET = 'set';
const DATE_UNSET = 'unset';

/** Date choices offered for a date field: set, unset, before today and after today. */
export function dateChoices(today: string): string[] {
  return [DATE_SET, DATE_UNSET, `before:${today}`, `after:${today}`];
}

export function dateChoiceLabel(value: string): string {
  if (value === DATE_SET) return 'Has a date';
  if (value === DATE_UNSET) return 'No date';
  const [op, date] = value.split(':');
  return `${op === 'before' ? 'Before' : 'After'} ${date}`;
}

export interface FilterColumnOptions {
  /** Values of each choice field, e.g. the slots in the dataset */
  choices?: Record<string, readonly string[]>;
  /** For date choices; YYYY-MM-DD */
  today: string;
}

/** The filter columns for a type, in field order, from the shared field list. */
export function filterColumns(type: ContentType, opts: FilterColumnOptions): FilterableCol[] {
  return CONTENT_FIELDS[type].flatMap((f): FilterableCol[] => {
    const label = f.label[0]!.toUpperCase() + f.label.slice(1);
    switch (f.kind) {
      case 'bool':
        return [
          {
            id: f.id,
            label,
            type: 'boolean',
            booleanLabels: { trueLabel: cap(f.yes ?? 'Yes'), falseLabel: cap(f.no ?? 'No') },
          },
        ];
      case 'number':
        return [{ id: f.id, label, type: 'number' }];
      case 'date':
        return [
          {
            id: f.id,
            label,
            type: 'enum',
            enumOptions: dateChoices(opts.today),
            enumLabel: dateChoiceLabel,
          },
        ];
      default: {
        const main: FilterableCol = f.choices
          ? { id: f.id, label, type: 'enum', enumOptions: opts.choices?.[f.id] ?? [] }
          : { id: f.id, label, type: 'string' };
        return [
          main,
          {
            id: `${f.id}${LETTERS}`,
            label: `${label} letters`,
            type: 'boolean',
            booleanLabels: {
              trueLabel: 'Has letters not in the Latin alphabet',
              falseLabel: 'Latin letters only',
            },
          },
        ];
      }
    }
  });
}

function cap(s: string): string {
  return s[0]!.toUpperCase() + s.slice(1);
}

function baseField(type: ContentType, columnId: string): ContentField | undefined {
  return findField(
    type,
    columnId.endsWith(LETTERS) ? columnId.slice(0, -LETTERS.length) : columnId,
  );
}

function anyOf(conditions: Condition[]): Item[] {
  if (conditions.length === 0) return [];
  return conditions.length === 1 ? conditions : [{ group: 'any', conditions }];
}

/** One column's filter as rule conditions; empty when the filter selects nothing. */
export function filterToConditions(
  type: ContentType,
  columnId: string,
  filter: ColumnFilter,
): Item[] {
  const field = baseField(type, columnId);
  if (!field) return [];
  if (columnId.endsWith(LETTERS)) {
    if (filter.kind !== 'range' || filter.min !== filter.max) return [];
    return [{ field: field.id, op: filter.min === 1 ? 'nonLatin' : 'latinOnly' }];
  }
  if (field.kind === 'bool') {
    if (filter.kind !== 'range' || filter.min !== filter.max || filter.min === undefined) return [];
    return [{ field: field.id, op: filter.min === 1 ? 'yes' : 'no' }];
  }
  if (field.kind === 'number') {
    if (filter.kind !== 'range') return [];
    if (filter.min !== undefined && filter.min === filter.max)
      return [{ field: field.id, op: 'eq', value: filter.min }];
    const out: Condition[] = [];
    if (filter.min !== undefined) out.push({ field: field.id, op: 'gte', value: filter.min });
    if (filter.max !== undefined) out.push({ field: field.id, op: 'lte', value: filter.max });
    return out;
  }
  if (field.kind === 'date') {
    if (filter.kind !== 'enum') return [];
    return anyOf(
      filter.values.flatMap((v): Condition[] => {
        if (v === DATE_SET) return [{ field: field.id, op: 'set' }];
        if (v === DATE_UNSET) return [{ field: field.id, op: 'unset' }];
        const [op, date] = v.split(':');
        return op === 'before' || op === 'after' ? [{ field: field.id, op, value: date }] : [];
      }),
    );
  }
  if (filter.kind === 'enum') {
    return anyOf(filter.values.map((v) => ({ field: field.id, op: 'equals', value: v })));
  }
  if (filter.kind !== 'string' || !filter.value) return [];
  const op = (
    {
      contains: 'contains',
      prefix: 'startsWith',
      suffix: 'endsWith',
      equals: 'equals',
      excludes: 'notContains',
    } as const
  )[filter.mode];
  return [{ field: field.id, op, value: filter.value }];
}

/** Every filter as conditions that must all hold. */
export function filtersToConditions(
  type: ContentType,
  filters: Record<string, ColumnFilter>,
): Item[] {
  return Object.entries(filters).flatMap(([id, f]) => filterToConditions(type, id, f));
}

/**
 * A condition (or a group of them) as the filter that shows it, when one does:
 * the Rules builder edits conditions with the same panels as the list filters.
 */
export function conditionToFilter(
  type: ContentType,
  item: Item,
): { columnId: string; filter: ColumnFilter } | null {
  if ('group' in item) {
    if (item.group === 'all') return rangeOf(type, item.conditions);
    if (item.conditions.length === 0) return null;
    const parts = item.conditions.map((c) => conditionToFilter(type, c));
    const first = parts[0];
    if (!first || first.filter.kind !== 'enum') return null;
    if (parts.some((p) => !p || p.columnId !== first.columnId || p.filter.kind !== 'enum'))
      return null;
    return {
      columnId: first.columnId,
      filter: {
        kind: 'enum',
        values: parts.flatMap((p) => (p!.filter.kind === 'enum' ? p!.filter.values : [])),
      },
    };
  }
  const field = findField(type, item.field);
  if (!field) return null;
  const v = item.value;
  switch (item.op) {
    case 'nonLatin':
    case 'latinOnly': {
      const n = item.op === 'nonLatin' ? 1 : 0;
      return { columnId: `${field.id}${LETTERS}`, filter: { kind: 'range', min: n, max: n } };
    }
    case 'yes':
    case 'no': {
      const n = item.op === 'yes' ? 1 : 0;
      return { columnId: field.id, filter: { kind: 'range', min: n, max: n } };
    }
    case 'gte':
      return { columnId: field.id, filter: { kind: 'range', min: Number(v) } };
    case 'lte':
      return { columnId: field.id, filter: { kind: 'range', max: Number(v) } };
    case 'eq':
      return { columnId: field.id, filter: { kind: 'range', min: Number(v), max: Number(v) } };
    case 'set':
    case 'unset':
      return { columnId: field.id, filter: { kind: 'enum', values: [item.op] } };
    case 'before':
    case 'after':
      return { columnId: field.id, filter: { kind: 'enum', values: [`${item.op}:${v}`] } };
    case 'equals':
      return field.choices
        ? { columnId: field.id, filter: { kind: 'enum', values: [String(v)] } }
        : { columnId: field.id, filter: { kind: 'string', mode: 'equals', value: String(v) } };
    case 'contains':
      return { columnId: field.id, filter: { kind: 'string', mode: 'contains', value: String(v) } };
    case 'notContains':
      return { columnId: field.id, filter: { kind: 'string', mode: 'excludes', value: String(v) } };
    case 'startsWith':
      return { columnId: field.id, filter: { kind: 'string', mode: 'prefix', value: String(v) } };
    case 'endsWith':
      return { columnId: field.id, filter: { kind: 'string', mode: 'suffix', value: String(v) } };
    default:
      // gt and lt have no inclusive range that matches the same rows for every value.
      return null;
  }
}

function rangeOf(type: ContentType, conditions: Condition[]) {
  const [a, b] = conditions;
  if (!a || !b || conditions.length !== 2 || a.field !== b.field) return null;
  const lo = [a, b].find((c) => c.op === 'gte');
  const hi = [a, b].find((c) => c.op === 'lte');
  if (!lo || !hi || findField(type, a.field)?.kind !== 'number') return null;
  return {
    columnId: a.field,
    filter: { kind: 'range', min: Number(lo.value), max: Number(hi.value) } as ColumnFilter,
  };
}

/**
 * A filter as items for a list joined by `join`. Null when the list can't say
 * it, such as a range inside an "any" group, since groups don't nest.
 */
export function filterToRuleItems(
  type: ContentType,
  join: 'all' | 'any',
  columnId: string,
  filter: ColumnFilter,
  nested: boolean,
): Item[] | null {
  const items = filterToConditions(type, columnId, filter);
  const first = items[0];
  if (!first) return items;
  const group: ConditionGroup =
    'group' in first ? first : { group: 'all', conditions: items as Condition[] };
  if (items.length === 1 && !('group' in first)) return items;
  if (group.group === join) return group.conditions;
  return nested ? null : [group];
}

/** One chip of a rule: the conditions one filter stands for, or a condition no filter shows. */
export type RuleChip =
  | { indexes: number[]; columnId: string; filter: ColumnFilter }
  | { indexes: number[]; item: Item };

/**
 * A list of conditions as chips. Conditions that one filter wrote as several
 * (a range under "all", several choices under "any") read back as one chip.
 */
export function ruleChips(type: ContentType, join: 'all' | 'any', items: Item[]): RuleChip[] {
  const out: RuleChip[] = [];
  items.forEach((item, i) => {
    const f = conditionToFilter(type, item);
    if (!f) return void out.push({ indexes: [i], item });
    const merged = !('group' in item) && mergeInto(out, join, item, f.columnId, f.filter, i);
    if (!merged) out.push({ indexes: [i], ...f });
  });
  return out;
}

function mergeInto(
  chips: RuleChip[],
  join: 'all' | 'any',
  item: Condition,
  columnId: string,
  filter: ColumnFilter,
  index: number,
): boolean {
  for (const chip of chips) {
    if (!('columnId' in chip) || chip.columnId !== columnId) continue;
    const prev = chip.filter;
    if (join === 'all' && prev.kind === 'range' && filter.kind === 'range') {
      if (item.op === 'gte' && prev.min === undefined && prev.max !== undefined) {
        chip.filter = { ...prev, min: filter.min };
      } else if (item.op === 'lte' && prev.max === undefined && prev.min !== undefined) {
        chip.filter = { ...prev, max: filter.max };
      } else continue;
      chip.indexes.push(index);
      return true;
    }
    if (join === 'any' && prev.kind === 'enum' && filter.kind === 'enum') {
      chip.filter = { kind: 'enum', values: [...prev.values, ...filter.values] };
      chip.indexes.push(index);
      return true;
    }
  }
  return false;
}

/** Swaps a chip's conditions for new ones, in the chip's place. */
export function replaceChip(items: Item[], indexes: number[], next: Item[]): Item[] {
  const at = Math.min(...indexes);
  const drop = new Set(indexes);
  const out: Item[] = [];
  items.forEach((item, i) => {
    if (i === at) out.push(...next);
    if (!drop.has(i)) out.push(item);
  });
  if (at >= items.length) out.push(...next);
  return out;
}
