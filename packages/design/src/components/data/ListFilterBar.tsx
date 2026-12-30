import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { CountBadge } from '../core/CountBadge';
import { useHotkey } from '@tanstack/react-hotkeys';
import { SlidersHorizontal } from 'lucide-react';
import {
  NAME_COLUMN,
  activeFilterChips,
  buildParsers,
  columnHue,
  countLabel,
  filterHints,
  filterValueLabel,
  isFilterActive,
  suggest,
  withSuggestion,
  type ColumnFilter,
  type FacetDef,
  type FilterSuggestion,
  type FilterableCol,
} from '@scrolled/list-filters';
import { FacetBar, type FacetBarChip, type FacetBarFacet } from './FacetBar';
import { FacetPill } from './FacetPill';
import { SuggestionList } from './SuggestionList';
import { PopoverPanel } from '../overlays/PopoverPanel';
import { useDebouncedValue } from '../../lib/useDebouncedValue';
import { useIsMobile } from '../../lib/useIsMobile';
import { usePopover } from '../../lib/usePopover';

const MORE = 'more';
const LIST_ID = 'facet-suggestions';

/** What the phone search screen needs from the bar. */
export interface ListFilterBarSearchScreen {
  query: string;
  onQueryChange: (q: string) => void;
  /** Commits the typed name and closes */
  onClose: () => void;
  chips: FacetBarChip[];
  onRemoveChip: (id: string) => void;
  suggestions: FilterSuggestion[];
  counts: ReadonlyMap<string, number>;
  examples: readonly string[];
  onApply: (s: FilterSuggestion) => void;
}

export interface ListFilterBarProps {
  filterable: readonly FilterableCol[];
  facets: readonly FacetDef[];
  filters: Record<string, ColumnFilter>;
  onChange: (columnId: string, value: ColumnFilter | null) => void;
  /** Lowercase plural for suggestion counts, e.g. "weapons" */
  entityPlural: string;
  /** Rows each suggestion would leave, keyed by suggestion id; called as a hook */
  useSuggestionCounts?: (
    query: string,
    filters: Record<string, ColumnFilter>,
  ) => ReadonlyMap<string, number>;
  /** One column's value panel inside the bar's popover */
  renderPanel: (col: FilterableCol, onClose: () => void) => ReactNode;
  /** The menu of every column behind "More" */
  renderMore: (onClose: () => void) => ReactNode;
  /** Phone: the sheet listing every filter */
  renderAllFilters?: (props: { onClose: () => void; onClearAll: () => void }) => ReactNode;
  /** Phone: the full-screen search the top bar opens */
  renderSearchScreen?: (props: ListFilterBarSearchScreen) => ReactNode;
  /** Phone: hands the top bar a way to open the search screen, or null when it goes */
  onSearchScreenAvailable?: (open: (() => void) | null) => void;
  onClearAll: () => void;
  /** Extra controls after the pills, e.g. a "for my character" toggle */
  actions?: (size: 'md' | 'lg') => ReactNode;
  /** A small badge on a pill or chip, e.g. which filters came from a character */
  marker?: (columnId: string) => ReactNode;
}

/** A list's search field and facet pills, each pill opening its column's value panel. */
export function ListFilterBar({
  filterable,
  facets,
  filters,
  onChange,
  entityPlural,
  useSuggestionCounts = noCounts,
  renderPanel,
  renderMore,
  renderAllFilters,
  renderSearchScreen,
  onSearchScreenAvailable,
  onClearAll,
  actions,
  marker,
}: ListFilterBarProps) {
  const isMobile = useIsMobile();
  const inputRef = useRef<HTMLInputElement>(null);
  const { open, close, openAt, coords, popoverRef } = usePopover<HTMLButtonElement, HTMLDivElement>(
    { gap: 12 },
  );
  const [openId, setOpenId] = useState<string | null>(null);
  const shownId = open ? openId : null;

  const focusField = () => inputRef.current?.focus();
  useHotkey('/', focusField);
  useHotkey('F', focusField);

  const nameFilter = filters[NAME_COLUMN];
  const typedName = nameFilter?.kind === 'string' && nameFilter.mode === 'contains';
  const [query, setQuery] = useState(typedName ? nameFilter.value : '');
  const settledQuery = useDebouncedValue(query, 250);

  // Follow the address when the name filter changes from elsewhere (Clear, a preset, back/forward).
  const urlName = typedName ? nameFilter.value : '';
  const lastSent = useRef(urlName);
  useEffect(() => {
    if (urlName !== lastSent.current) {
      lastSent.current = urlName;
      setQuery(urlName);
    }
  }, [urlName]);

  const commitName = (value: string) => {
    if (value === lastSent.current) return;
    lastSent.current = value;
    onChange(NAME_COLUMN, value ? { kind: 'string', mode: 'contains', value } : null);
  };

  const parsers = useMemo(() => buildParsers(filterable, facets), [filterable, facets]);
  const hints = useMemo(() => filterHints(filterable, facets), [filterable, facets]);
  const items = useMemo(() => suggest(query, parsers), [query, parsers]);
  const counts = useSuggestionCounts(query, filters);
  const [focused, setFocused] = useState(false);
  const [menuOpen, setMenuOpen] = useState(true);
  const [active, setActive] = useState(0);

  // Text that reads as a filter waits for ↵ rather than searching names as it's typed.
  useEffect(() => {
    const value = settledQuery.trim();
    if (suggest(value, parsers).some((s) => s.columnId !== NAME_COLUMN)) return;
    commitName(value);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the typed value drives this
  }, [settledQuery]);

  const apply = (s: FilterSuggestion, keepOpen: boolean) => {
    if (s.filter.kind === 'string') {
      commitName(s.filter.value);
      setMenuOpen(false);
      return;
    }
    onChange(s.columnId, withSuggestion(filters, s)[s.columnId]!);
    setQuery(s.remainder);
    setActive(0);
    // Stay open while text is left so "thief 30-50" takes two ↵ presses.
    setMenuOpen(keepOpen || s.remainder.trim() !== '');
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const showing = menuOpen && items.length > 0;
    if (e.key === 'Escape' && menuOpen) {
      setMenuOpen(false);
    } else if (!showing) {
      if (e.key === 'ArrowDown') setMenuOpen(true);
      return;
    } else if (e.key === 'ArrowDown') {
      setActive((i) => (i + 1) % items.length);
    } else if (e.key === 'ArrowUp') {
      setActive((i) => (i - 1 + items.length) % items.length);
    } else if (e.key === 'Enter' || (e.key === 'Tab' && !e.shiftKey)) {
      apply(items[Math.min(active, items.length - 1)]!, e.key === 'Tab');
    } else {
      return;
    }
    e.preventDefault();
  };

  const showMenu =
    focused && menuOpen && (items.length > 0 || (query === '' && hints.examples.length > 0));
  const activeIndex = Math.min(active, items.length - 1);

  const byId = useMemo(() => new Map(filterable.map((c) => [c.id, c])), [filterable]);

  const pills: FacetBarFacet[] = facets.flatMap((f) => {
    const col = byId.get(f.columnId);
    if (!col) return [];
    const filter = filters[f.columnId];
    return [
      {
        id: f.columnId,
        label: f.label,
        hue: f.hue,
        valueLabel: isFilterActive(filter) ? filterValueLabel(col, filter) : undefined,
        marker: marker?.(f.columnId),
      },
    ];
  });

  const facetIds = new Set(facets.map((f) => f.columnId));
  const chips: FacetBarChip[] = filterable.flatMap((col) => {
    const filter = filters[col.id];
    if (facetIds.has(col.id) || !isFilterActive(filter)) return [];
    if (col.id === NAME_COLUMN && typedName) return [];
    return [
      {
        id: col.id,
        label: col.label,
        value: filterValueLabel(col, filter),
        hue: columnHue(col.id),
        marker: marker?.(col.id),
      },
    ];
  });

  const toggle = (id: string, anchor: HTMLElement) => {
    if (shownId === id) {
      close();
      return;
    }
    setOpenId(id);
    openAt(anchor);
  };

  const openCol = shownId && shownId !== MORE ? byId.get(shownId) : undefined;
  const [allOpen, setAllOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    if (!isMobile || !onSearchScreenAvailable) return;
    onSearchScreenAvailable(() => setSearchOpen(true));
    return () => onSearchScreenAvailable(null);
  }, [isMobile, onSearchScreenAvailable]);

  const activeChips: FacetBarChip[] = activeFilterChips(filterable, facets, filters).filter(
    (c) => !(c.id === NAME_COLUMN && typedName),
  );

  const valuePanel = (
    <>
      {shownId && (
        <PopoverPanel
          label={openCol ? `${openCol.label} filter` : 'Filter'}
          onClose={close}
          panelRef={popoverRef}
          coords={coords}
          widthClassName={openCol ? 'w-[330px]' : 'w-80'}
          arrowLeft={coords ? coords.anchorX - coords.left : undefined}
          className={isMobile ? undefined : 'rounded-[18px]'}
        >
          {openCol ? (
            <PanelSlot key={openCol.id}>{renderPanel(openCol, close)}</PanelSlot>
          ) : (
            renderMore(close)
          )}
        </PopoverPanel>
      )}
    </>
  );

  if (isMobile) {
    return (
      <>
        {/* The fade hints that the row scrolls sideways. */}
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 [mask-image:linear-gradient(90deg,#000_85%,transparent)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            type="button"
            onClick={() => setAllOpen(true)}
            data-surface="tooltip"
            className="sc-focus-ring inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full bg-[var(--surface-tooltip)] px-3.5 text-[13px] font-bold text-[color:var(--text-on-tooltip)]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            All filters
            {activeChips.length > 0 && (
              <CountBadge count={activeChips.length} label={`${activeChips.length} active`} />
            )}
          </button>
          {actions?.('lg')}
          {pills.map((p) => (
            <FacetPill
              key={p.id}
              size="lg"
              label={p.label}
              valueLabel={p.valueLabel}
              hue={p.hue}
              marker={p.marker}
              open={shownId === p.id}
              onClick={(e) => toggle(p.id, e.currentTarget)}
            />
          ))}
        </div>
        {valuePanel}
        {allOpen &&
          renderAllFilters?.({
            onClose: () => setAllOpen(false),
            onClearAll: () => {
              setQuery('');
              onClearAll();
            },
          })}
        {searchOpen &&
          renderSearchScreen?.({
            query,
            onQueryChange: (q) => {
              setQuery(q);
              setActive(0);
            },
            onClose: () => {
              commitName(query.trim());
              setSearchOpen(false);
            },
            chips: activeChips,
            onRemoveChip: (id) => {
              if (id === NAME_COLUMN) setQuery('');
              onChange(id, null);
            },
            suggestions: items,
            counts,
            examples: hints.examples,
            onApply: (s) => apply(s, true),
          })}
      </>
    );
  }

  return (
    <>
      <FacetBar
        facets={pills}
        chips={chips}
        query={query}
        onQueryChange={(q) => {
          setQuery(q);
          setActive(0);
          setMenuOpen(true);
        }}
        onOpenFacet={toggle}
        onOpenMore={(anchor) => toggle(MORE, anchor)}
        onClear={(id) => {
          if (id === NAME_COLUMN) setQuery('');
          onChange(id, null);
        }}
        openId={shownId}
        actions={actions?.('md')}
        inputRef={inputRef}
        placeholder={hints.placeholder}
        shortcut="/"
        inputProps={{
          'aria-label': 'Filter by name',
          'aria-keyshortcuts': '/ F',
          role: 'combobox',
          'aria-autocomplete': 'list',
          'aria-expanded': showMenu && items.length > 0,
          'aria-controls': `${LIST_ID}-list`,
          'aria-activedescendant':
            showMenu && items.length > 0 ? `${LIST_ID}-${activeIndex}` : undefined,
          onKeyDown,
          onFocus: () => setFocused(true),
          onBlur: () => setFocused(false),
        }}
      >
        {showMenu && (
          <div className="absolute left-0 top-[calc(100%+8px)] z-40 w-[min(460px,100%)]">
            <SuggestionList
              idPrefix={LIST_ID}
              aria-label="Filter suggestions"
              items={items.map((s) => {
                const n = counts.get(s.id);
                return {
                  id: s.id,
                  icon: s.icon,
                  hue: s.hue,
                  label: s.columnLabel,
                  value: s.valueLabel,
                  count: n == null ? undefined : countLabel(n, entityPlural),
                };
              })}
              activeIndex={activeIndex}
              onHighlight={setActive}
              onSelect={(_, i) => apply(items[i]!, false)}
              examples={query === '' ? hints.examples : undefined}
              onExample={(ex) => {
                setQuery(ex);
                setActive(0);
              }}
            />
          </div>
        )}
      </FacetBar>
      {valuePanel}
    </>
  );
}

const NO_COUNTS: ReadonlyMap<string, number> = new Map();
function noCounts(): ReadonlyMap<string, number> {
  return NO_COUNTS;
}

/** Remounts the panel per column, so its draft starts from that column's value. */
function PanelSlot({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
