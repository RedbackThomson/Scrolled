import type { FacetDef, FilterableCol } from '@scrolled/list-filters';
import { AllFiltersSheet as AllFiltersSheetView } from '@scrolled/design';
import type { ColumnFilter, FacetSource } from '@/db';
import { FilterMenuContent } from './FilterMenu';
import { FilterValuePanel } from './FilterValuePanel';

interface AllFiltersSheetProps {
  filterable: readonly FilterableCol[];
  facets: readonly FacetDef[];
  source: FacetSource;
  filters: Record<string, ColumnFilter>;
  onChange: (columnId: string, value: ColumnFilter | null) => void;
  onClearAll: () => void;
  /** Rows matching the current filters */
  total: number;
  entityPlural: string;
  onClose: () => void;
}

/** The design package's phone filter sheet, with this list's value panels. */
export function AllFiltersSheet({ source, onChange, ...props }: AllFiltersSheetProps) {
  const { filterable, facets, filters, entityPlural } = props;
  return (
    <AllFiltersSheetView
      {...props}
      renderPanel={(col, onDone) => (
        <FilterValuePanel
          key={col.id}
          col={col}
          source={source}
          filters={filters}
          onChange={onChange}
          onClose={onDone}
          facet={facets.find((f) => f.columnId === col.id)}
          entityPlural={entityPlural}
        />
      )}
      renderMore={(onDone) => (
        <FilterMenuContent
          filterable={filterable}
          source={source}
          filters={filters}
          onChange={onChange}
          onClose={onDone}
          facets={facets}
        />
      )}
    />
  );
}
