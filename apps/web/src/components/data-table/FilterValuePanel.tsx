import { useMemo, useState, type ReactNode } from 'react';
import {
  FilterValuePanel as FilterValuePanelView,
  useDebouncedValue,
  type FilterValueCounts,
} from '@scrolled/design';
import { JOB_LEVEL_BRACKETS } from '@scrolled/game-db/domain/jobs';
import {
  isFilterActive,
  withoutColumn,
  type FacetDef,
  type FilterableCol,
} from '@scrolled/list-filters';
import type { ColumnFilter, FacetSource } from '@/db';
import { useColumnHistogram, useEnumValueCounts, useMatchCounts } from './useFacetQueries';

const LEVEL_QUICK_RANGES = JOB_LEVEL_BRACKETS.map((b) => ({
  label: b.max == null ? `${b.name} (${b.min}+)` : `${b.name} (${b.min}–${b.max})`,
  value: [b.min, b.max ?? Infinity] as [number, number],
}));

export interface FilterValuePanelProps {
  col: FilterableCol;
  source: FacetSource;
  filters: Record<string, ColumnFilter>;
  onChange: (columnId: string, value: ColumnFilter | null) => void;
  onClose: () => void;
  facet?: FacetDef;
  /** Rendered before the title, e.g. a back button */
  leading?: ReactNode;
  /** Lowercase plural for the phone sheet's "Show 38 weapons" */
  entityPlural?: string;
}

/** The design package's value panel, fed with this list's live counts. */
export function FilterValuePanel({
  col,
  source,
  filters,
  onChange,
  onClose,
  facet,
  leading,
  entityPlural,
}: FilterValuePanelProps) {
  const current = filters[col.id];
  const [draft, setDraft] = useState<ColumnFilter | null>(isFilterActive(current) ? current : null);

  const others = useMemo(() => withoutColumn(filters, col.id), [filters, col.id]);
  const candidate = useMemo(
    () => (draft && isFilterActive(draft) ? { ...others, [col.id]: draft } : others),
    [others, draft, col.id],
  );
  const settled = useDebouncedValue(candidate, 150);
  const countSets = useMemo(() => [settled], [settled]);
  const match = useMatchCounts(source, countSets).data?.[0];

  const enumValues = useEnumValueCounts(
    source,
    col.id,
    col.type === 'enum' ? (col.enumOptions ?? []) : [],
    filters,
  );
  const booleanSets = useMemo(
    () =>
      col.type === 'boolean'
        ? [1, 0].map((n) => ({
            ...others,
            [col.id]: { kind: 'range', min: n, max: n } as ColumnFilter,
          }))
        : [],
    [others, col.id, col.type],
  );
  const booleanCounts = useMatchCounts(source, booleanSets).data;
  const histogram = useColumnHistogram(source, col.id, filters, undefined, col.type === 'number');

  const counts: FilterValueCounts = {
    match,
    enumValues,
    boolean: booleanCounts ? [booleanCounts[0], booleanCounts[1]] : undefined,
    histogram: histogram.data,
    histogramLoading: histogram.isLoading,
  };

  return (
    <FilterValuePanelView
      col={col}
      value={current}
      onChange={onChange}
      onClose={onClose}
      counts={counts}
      onDraftChange={setDraft}
      facet={facet}
      levelQuickRanges={LEVEL_QUICK_RANGES}
      leading={leading}
      entityPlural={entityPlural}
    />
  );
}
