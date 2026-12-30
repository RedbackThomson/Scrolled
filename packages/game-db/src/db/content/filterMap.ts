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
    if (item.group !== 'any' || item.conditions.length === 0) return null;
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
