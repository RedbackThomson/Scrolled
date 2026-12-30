import type { LucideIcon } from 'lucide-react';

export type StringFilterMode = 'contains' | 'prefix' | 'suffix' | 'equals' | 'excludes';

/** One column's filter value, as list queries and addresses carry it. */
export type ColumnFilter =
  | { kind: 'string'; mode: StringFilterMode; value: string }
  | { kind: 'enum'; values: string[] }
  | { kind: 'range'; min?: number; max?: number };

export type FilterType = 'string' | 'number' | 'enum' | 'boolean';

/** Display labels for boolean filter columns (DB stores 0/1). */
export interface BooleanFilterLabels {
  /** Label for the "matches 1" option (e.g. `Cash`). */
  trueLabel: string;
  /** Label for the "matches 0" option (e.g. `Regular`). */
  falseLabel: string;
}

/** A column a list can filter on, as the filter bar, menus and parser see it. */
export interface FilterableCol {
  id: string;
  label: string;
  type: FilterType;
  icon?: LucideIcon;
  enumOptions?: readonly string[];
  enumLabel?: (value: string) => string;
  booleanLabels?: BooleanFilterLabels;
}

/** Row counts of a number column in equal-width bins starting at `min`. */
export interface ColumnHistogram {
  min: number;
  max: number;
  binWidth: number;
  bins: number[];
}
