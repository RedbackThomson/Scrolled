import { useCallback } from 'react';
import { ListFilterBar as ListFilterBarView } from '@scrolled/design';
import type { FacetDef, FilterableCol } from '@scrolled/list-filters';
import type { ColumnFilter, FacetSource } from '@/db';
import type { CollectionEntityType } from '@/db/user';
import { useListChrome } from '@/stores/listChrome';
import { FilterMenuContent } from './FilterMenu';
import { FilterValuePanel } from './FilterValuePanel';
import { useFacetSuggestions } from './useFacetSuggestions';
import { AllFiltersSheet } from './AllFiltersSheet';
import { MobileListSearch } from './MobileListSearch';
import {
  CharacterFilterMarker,
  ForCharacterButton,
} from '@/components/characters/ForCharacterButton';
import { sameFilter, type CharacterListScope } from '@/components/characters/characterFilters';
import { useCharacterListFilters } from '@/components/characters/useCharacterListFilters';

interface ListFilterBarProps {
  filterable: readonly FilterableCol[];
  facets: readonly FacetDef[];
  source: FacetSource;
  filters: Record<string, ColumnFilter>;
  onChange: (columnId: string, value: ColumnFilter | null) => void;
  /** Lowercase plural for suggestion counts, e.g. "weapons" */
  entityPlural: string;
  /** Rows matching the current filters */
  total: number;
  onClearAll: () => void;
  /** Lets phone search results show avatars and link to rows */
  entity?: CollectionEntityType;
  /** Offers "For my character" filling this page's filters */
  characterScope?: CharacterListScope;
}

/** The design package's filter bar, wired to this list's counts, characters and phone chrome. */
export function ListFilterBar({
  filterable,
  facets,
  source,
  filters,
  onChange,
  entityPlural,
  total,
  onClearAll,
  entity,
  characterScope,
}: ListFilterBarProps) {
  const useSuggestionCounts = (query: string, current: Record<string, ColumnFilter>) =>
    useFacetSuggestions(query, { filterable, facets, source, filters: current }).counts;

  const forCharacter = useCharacterListFilters(characterScope);
  const known = new Set(filterable.map((c) => c.id));
  const characterEntries = Object.entries(forCharacter?.filters ?? {}).filter(([id]) =>
    known.has(id),
  );
  const fromCharacter = new Set(
    characterEntries.filter(([id, f]) => sameFilter(filters[id], f)).map(([id]) => id),
  );
  const characterApplied =
    characterEntries.length > 0 && fromCharacter.size === characterEntries.length;
  const toggleCharacter = () => {
    for (const [id, f] of characterEntries) {
      if (characterApplied) onChange(id, null);
      else if (!fromCharacter.has(id)) onChange(id, f);
    }
  };

  const setChromeSearch = useListChrome((s) => s.setSearch);
  const onSearchScreenAvailable = useCallback(
    (open: (() => void) | null) =>
      setChromeSearch(open ? { placeholder: `Filter ${entityPlural}…`, open } : null),
    [setChromeSearch, entityPlural],
  );

  return (
    <ListFilterBarView
      filterable={filterable}
      facets={facets}
      filters={filters}
      onChange={onChange}
      entityPlural={entityPlural}
      useSuggestionCounts={useSuggestionCounts}
      onClearAll={onClearAll}
      renderPanel={(col, close) => (
        <FilterValuePanel
          col={col}
          source={source}
          filters={filters}
          onChange={onChange}
          onClose={close}
          facet={facets.find((f) => f.columnId === col.id)}
          entityPlural={entityPlural}
        />
      )}
      renderMore={(close) => (
        <FilterMenuContent
          filterable={filterable}
          source={source}
          filters={filters}
          onChange={onChange}
          onClose={close}
          facets={facets}
        />
      )}
      renderAllFilters={({ onClose, onClearAll: clearAll }) => (
        <AllFiltersSheet
          filterable={filterable}
          facets={facets}
          source={source}
          filters={filters}
          onChange={onChange}
          onClearAll={clearAll}
          total={total}
          entityPlural={entityPlural}
          onClose={onClose}
        />
      )}
      renderSearchScreen={(screen) => (
        <MobileListSearch
          {...screen}
          source={source}
          filters={filters}
          entity={entity}
          entityPlural={entityPlural}
        />
      )}
      onSearchScreenAvailable={onSearchScreenAvailable}
      actions={
        characterScope
          ? (size) => (
              <ForCharacterButton
                character={forCharacter?.character ?? null}
                applied={characterApplied}
                onToggle={toggleCharacter}
                size={size}
              />
            )
          : undefined
      }
      marker={(id) =>
        forCharacter && fromCharacter.has(id) ? (
          <CharacterFilterMarker character={forCharacter.character} />
        ) : undefined
      }
    />
  );
}
