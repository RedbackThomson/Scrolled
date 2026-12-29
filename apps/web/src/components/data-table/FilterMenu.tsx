import type { FacetDef, FilterableCol } from '@scrolled/list-filters';
import { FilterMenu } from '@scrolled/design';
import type { ColumnFilter, FacetSource } from '@/db';
import { FilterValuePanel } from './FilterValuePanel';

interface FilterMenuContentProps {
  filterable: readonly FilterableCol[];
  source: FacetSource;
  filters: Record<string, ColumnFilter>;
  onChange: (columnId: string, value: ColumnFilter | null) => void;
  onClose: () => void;
  facets?: readonly FacetDef[];
}

/** The design package's filter menu, stepping into this list's value panels. */
export function FilterMenuContent({
  filterable,
  source,
  filters,
  onChange,
  onClose,
  facets,
}: FilterMenuContentProps) {
  return (
    <FilterMenu
      filterable={filterable}
      filters={filters}
      onChange={onChange}
      onClose={onClose}
      renderPanel={(col, back) => (
        <FilterValuePanel
          col={col}
          source={source}
          filters={filters}
          onChange={onChange}
          onClose={onClose}
          facet={facets?.find((f) => f.columnId === col.id)}
          leading={back}
        />
      )}
    />
  );
}
