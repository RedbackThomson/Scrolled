import type { ColumnFilter } from './types';
import { NAME_COLUMN, type FilterSuggestion } from './smartQuery';

export function withoutColumn(
  filters: Record<string, ColumnFilter>,
  columnId: string,
): Record<string, ColumnFilter> {
  const { [columnId]: _omitted, ...rest } = filters;
  return rest;
}

/** The filters a suggestion would leave active; enum values add to the column's existing ones. */
export function withSuggestion(
  filters: Record<string, ColumnFilter>,
  s: FilterSuggestion,
): Record<string, ColumnFilter> {
  const existing = filters[s.columnId];
  const next =
    s.filter.kind === 'enum' && existing?.kind === 'enum'
      ? { kind: 'enum' as const, values: [...new Set([...existing.values, ...s.filter.values])] }
      : s.filter;
  // A typed token isn't also a name search, so structured counts ignore the name filter.
  const base = s.columnId === NAME_COLUMN ? filters : withoutColumn(filters, NAME_COLUMN);
  return { ...base, [s.columnId]: next };
}
