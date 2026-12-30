import { useMemo, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FilterValuePanel, useDebouncedValue, type FilterValueCounts } from '@scrolled/design';
import {
  isFilterActive,
  withoutColumn,
  type ColumnFilter,
  type FacetDef,
  type FilterableCol,
} from '@scrolled/list-filters';
import type { ContentType } from '@scrolled/game-db/db/content';
import { JOB_LEVEL_QUICK_RANGES } from '@scrolled/game-db/domain/jobs';
import { getAdmin } from '@/lib/client';
import { splitStatus } from '@/lib/browseFilters';
import { useApplied } from '@/lib/useApplied';
import { useBrowseCounts } from '@/lib/useBrowseCounts';

interface BrowseFilterPanelProps {
  type: ContentType;
  col: FilterableCol;
  filters: Record<string, ColumnFilter>;
  onChange: (columnId: string, value: ColumnFilter | null) => void;
  onClose: () => void;
  facet?: FacetDef;
  leading?: ReactNode;
  entityPlural: string;
}

/** The shared value panel, counting against the draft in the admin worker. */
export function BrowseFilterPanel({
  type,
  col,
  filters,
  onChange,
  onClose,
  facet,
  leading,
  entityPlural,
}: BrowseFilterPanelProps) {
  const applied = useApplied();
  const current = filters[col.id];
  const [draft, setDraft] = useState<ColumnFilter | null>(isFilterActive(current) ? current : null);
  const others = useMemo(() => withoutColumn(filters, col.id), [filters, col.id]);
  const candidate = useMemo(
    () => (draft && isFilterActive(draft) ? { ...others, [col.id]: draft } : others),
    [others, draft, col.id],
  );
  const settled = useDebouncedValue(candidate, 150);

  const sets = useMemo(() => {
    const out: Record<string, ColumnFilter>[] = [settled];
    if (col.type === 'enum') {
      for (const v of col.enumOptions ?? [])
        out.push({ ...others, [col.id]: { kind: 'enum', values: [v] } });
    } else if (col.type === 'boolean') {
      for (const n of [1, 0]) out.push({ ...others, [col.id]: { kind: 'range', min: n, max: n } });
    }
    return out;
  }, [settled, others, col]);
  const counts = useBrowseCounts(type, sets).data;

  const histogram = useQuery({
    queryKey: ['browse-histogram', applied, type, col.id, others],
    queryFn: () => {
      const { status, content } = splitStatus(others);
      return getAdmin().histogram(type, col.id, content, status);
    },
    enabled: applied >= 0 && col.type === 'number',
  });

  const value: FilterValueCounts = {
    match: counts?.[0],
    enumValues:
      col.type === 'enum' && counts
        ? new Map((col.enumOptions ?? []).map((v, i) => [v, counts[i + 1]!]))
        : undefined,
    boolean: col.type === 'boolean' && counts ? [counts[1], counts[2]] : undefined,
    histogram: histogram.data,
    histogramLoading: histogram.isLoading,
  };

  return (
    <FilterValuePanel
      col={col}
      value={current}
      onChange={onChange}
      onClose={onClose}
      counts={value}
      onDraftChange={setDraft}
      facet={facet}
      levelQuickRanges={JOB_LEVEL_QUICK_RANGES}
      leading={leading}
      entityPlural={entityPlural}
    />
  );
}
