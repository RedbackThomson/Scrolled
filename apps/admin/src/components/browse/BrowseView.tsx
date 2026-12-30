import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import {
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
  type VisibilityState,
} from '@tanstack/react-table';
import {
  CircleHelp,
  Eye,
  EyeOff,
  Map as MapIcon,
  PencilLine,
  Sparkles,
  UserX,
  type LucideIcon,
} from 'lucide-react';
import {
  Button,
  Chip,
  DisplayOptionsMenu,
  ENTITY_HUES,
  FilterMenu,
  ListFilterBar,
  ListMetaRow,
  ListTable,
  Pagination,
  PresetTile,
  Segmented,
  SelectionDock,
  SlotTile,
  useDebouncedValue,
  useRowSelection,
} from '@scrolled/design';
import {
  buildParsers,
  isFilterActive,
  suggest,
  withSuggestion,
  type ColumnFilter,
  type FilterableCol,
} from '@scrolled/list-filters';
import {
  BROWSE_COLUMNS,
  CONTENT_TYPE_DEFS,
  CONTENT_TYPES,
  filtersToConditions,
  type BrowseRow,
  type ContentRule,
  type ContentType,
} from '@scrolled/game-db/db/content';
import { getAdmin } from '@/lib/client';
import { setChoices, updateRule } from '@/lib/edits';
import { newId, plural } from '@/lib/text';
import { useApplied } from '@/lib/useApplied';
import { BROWSE_FACETS, STATUS, TYPE_ICONS, browseColumns, splitStatus } from '@/lib/browseFilters';
import { useDraft } from '@/stores/draft';
import { useUi } from '@/stores/ui';
import { BrowseFilterPanel } from '@/components/browse/BrowseFilterPanel';
import { useBrowseCounts } from '@/lib/useBrowseCounts';
import { BulkEditDialog } from '@/components/browse/BulkEditDialog';
import { EntryPanel } from '@/components/browse/EntryPanel';
import { LinkPicker } from '@/components/browse/LinkPicker';
import { useLinkPicker } from '@/components/browse/useLinkPicker';

const PAGE = 50;
const SLOT = 'icon';

/** Starting points for finding gaps worth filling. */
const GAPS: {
  label: string;
  type: ContentType;
  icon: LucideIcon;
  hue: number;
  filters: Record<string, ColumnFilter>;
}[] = [
  {
    label: 'Quest items nothing drops',
    type: 'item',
    icon: CircleHelp,
    hue: 70,
    filters: {
      questItem: { kind: 'range', min: 1, max: 1 },
      neededBy: { kind: 'range', min: 1 },
      knownSource: { kind: 'range', min: 0, max: 0 },
    },
  },
  {
    label: 'Mobs on no map',
    type: 'mob',
    icon: MapIcon,
    hue: 20,
    filters: { maps: { kind: 'range', min: 0, max: 0 } },
  },
  {
    label: 'NPCs with no name',
    type: 'npc',
    icon: UserX,
    hue: 150,
    filters: { placeholder: { kind: 'range', min: 1, max: 1 } },
  },
];

const today = () => new Date().toISOString().slice(0, 10);

function hueFor(type: ContentType): number {
  return ENTITY_HUES[type === 'weapon' ? 'equip' : type];
}

function StatusChip({ row }: { row: BrowseRow }) {
  const d = row.decision;
  if (d.hidden)
    return (
      <Chip tone="danger" icon={EyeOff}>
        {d.by === 'choice' ? 'Hidden by you' : 'Hidden by rule'}
      </Chip>
    );
  if (d.by === 'choice' && d.overrides.length)
    return (
      <Chip tone="ok" icon={Eye}>
        Kept by you
      </Chip>
    );
  if (d.by === 'keepRule')
    return (
      <Chip tone="ok" icon={Eye}>
        Kept by rule
      </Chip>
    );
  if (row.needsHidden) return <Chip tone="gold">Needs a hidden quest</Chip>;
  return <span className="text-muted-foreground text-xs font-semibold">Visible</span>;
}

export function BrowseView() {
  const applied = useApplied();
  const ui = useUi();
  const change = useDraft((s) => s.change);
  const picker = useLinkPicker();
  const [bulkIds, setBulkIds] = useState<number[] | null>(null);
  const def = CONTENT_TYPE_DEFS[ui.type];
  const { status, content } = splitStatus(ui.filters);

  const choices = useQuery({
    queryKey: ['choices', applied, ui.type],
    queryFn: () => getAdmin().choiceValues(ui.type),
    enabled: applied >= 0,
  });
  const filterable = useMemo(
    () => browseColumns(ui.type, choices.data ?? {}, today()),
    [ui.type, choices.data],
  );
  const facets = BROWSE_FACETS[ui.type];

  const query = {
    type: ui.type,
    filters: content,
    status,
    sort: ui.sort ?? undefined,
    offset: ui.page * PAGE,
    limit: PAGE,
  };
  const list = useQuery({
    queryKey: ['browse', applied, query],
    queryFn: () => getAdmin().browse(query),
    enabled: applied >= 0,
    placeholderData: (prev) => prev,
  });
  const unfiltered = useBrowseCounts(ui.type, [{}]).data?.[0];
  const typeCounts = useQueries({
    queries: CONTENT_TYPES.map((type) => ({
      queryKey: ['type-count', type],
      queryFn: () =>
        getAdmin()
          .browse({ type, limit: 1 })
          .then((r) => r.total),
      enabled: applied >= 0,
    })),
  });
  const rows = list.data?.rows ?? [];
  const total = list.data?.total ?? 0;
  const filtering = Object.values(ui.filters).some(isFilterActive);

  const resolveAll = async () =>
    (await getAdmin().browseIds({ ...query, offset: 0, limit: undefined })).map(String);
  const selection = useRowSelection(`${ui.type}:${JSON.stringify(ui.filters)}`, resolveAll);
  const selectedCount = selection.allMatching ? total : selection.ids.size;
  const setUi = ui.set;
  useEffect(() => setUi({ selectedCount }), [selectedCount, setUi]);

  const selectedEntries = async () => {
    const ids = selection.allMatching ? await resolveAll() : [...selection.ids];
    return getAdmin().names(ui.type, ids.map(Number));
  };

  const setFilter = (id: string, value: ColumnFilter | null) => {
    const { [id]: _old, ...rest } = ui.filters;
    ui.set({ filters: value ? { ...rest, [id]: value } : rest, page: 0 });
  };

  const decide = (decision: 'hide' | 'keep' | null, entries: { id: number; name: string }[]) => {
    change((f) => setChoices(f, ui.type, entries, decision));
    selection.clear();
    const n = plural(entries.length, def.one, def.many);
    ui.notify(
      decision === 'hide'
        ? `Hid ${n}`
        : decision === 'keep'
          ? `Kept ${n} visible`
          : 'Removed your choice',
      true,
    );
  };

  const hideMatching = async () =>
    decide('hide', await getAdmin().names(ui.type, (await resolveAll()).map(Number)));

  const toRule = async () => {
    const rule: ContentRule = {
      id: newId('r'),
      name: `Hide ${def.many} like this`,
      enabled: true,
      action: 'hide',
      type: ui.type,
      match: 'all',
      conditions: filtersToConditions(ui.type, content),
    };
    change((f) => updateRule(f, rule));
    ui.set({ tab: 'rules', ruleId: rule.id });
    const view = await getAdmin().ruleView(rule, { limit: 1 });
    const statusNote =
      status === 'all'
        ? ''
        : ' A rule matches entries whatever their status, so the status filter isn’t part of it.';
    ui.notify(
      `Made a rule from your filters. It hides ${plural(view.count, def.one, def.many)}.${statusNote}`,
      true,
    );
  };

  const parsers = useMemo(() => buildParsers(filterable, facets), [filterable, facets]);
  const type = ui.type;
  const useSuggestionCounts = (q: string, filters: Record<string, ColumnFilter>) => {
    const settled = useDebouncedValue(q, 150);
    const items = useMemo(() => suggest(settled, parsers), [settled]);
    const sets = useMemo(() => items.map((s) => withSuggestion(filters, s)), [items, filters]);
    const counts = useBrowseCounts(type, sets);
    return useMemo(() => {
      const out = new Map<string, number>();
      if (counts.isPlaceholderData) return out;
      counts.data?.forEach((n, i) => {
        const s = items[i];
        if (s) out.set(s.id, n);
      });
      return out;
    }, [counts.data, counts.isPlaceholderData, items]);
  };

  const panel = (col: FilterableCol, close: () => void, leading?: ReactNode) => (
    <BrowseFilterPanel
      key={col.id}
      type={ui.type}
      col={col}
      filters={ui.filters}
      onChange={setFilter}
      onClose={close}
      facet={facets.find((f) => f.columnId === col.id)}
      leading={leading}
      entityPlural={def.many}
    />
  );

  const [visibility, setVisibility] = useState<VisibilityState>({});
  const columns = useMemo<ColumnDef<BrowseRow>[]>(
    () => [
      {
        id: SLOT,
        header: '',
        enableHiding: false,
        cell: () => <SlotTile icon={TYPE_ICONS[type]} hue={hueFor(type)} size={36} />,
      },
      {
        id: 'name',
        header: 'Name',
        enableHiding: false,
        cell: ({ row }) => (
          <span
            className={`font-semibold ${row.original.decision.hidden ? 'text-muted-foreground line-through' : ''}`}
          >
            {row.original.name}
            <span className="text-muted-foreground ml-2 font-mono text-[11px] font-normal">
              {row.original.id}
            </span>
          </span>
        ),
      },
      ...BROWSE_COLUMNS[type].map(
        (c): ColumnDef<BrowseRow> => ({
          id: c.id,
          header: c.label,
          cell: ({ row }) => {
            const v = row.original.cols[c.id];
            return (
              <span className={c.numeric ? 'tabular-nums' : undefined}>
                {v == null ? '—' : typeof v === 'number' ? v.toLocaleString() : String(v)}
              </span>
            );
          },
        }),
      ),
      {
        id: STATUS,
        header: 'Status',
        enableHiding: false,
        cell: ({ row }) => <StatusChip row={row.original} />,
      },
    ],
    [type],
  );
  const table = useReactTable({
    data: rows,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (r) => String(r.id),
    state: { columnVisibility: visibility },
    onColumnVisibilityChange: setVisibility,
    manualSorting: true,
  });
  const pageIds = rows.map((r) => String(r.id));

  const typeOptions = CONTENT_TYPES.map((t, i) => ({
    value: t,
    label: CONTENT_TYPE_DEFS[t].label,
    badge: typeCounts[i]?.data?.toLocaleString(),
  }));

  return (
    <>
      <section className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <div className="flex flex-col gap-3 px-5 pb-2 pt-4">
          <div>
            <Segmented
              value={ui.type}
              onChange={(v) => ui.setType(v as ContentType)}
              options={typeOptions}
              size="sm"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {GAPS.map((g) => (
              <PresetTile
                key={g.label}
                compact
                icon={g.icon}
                hue={g.hue}
                label={g.label}
                active={
                  g.type === ui.type && JSON.stringify(g.filters) === JSON.stringify(ui.filters)
                }
                onClick={() => {
                  ui.setType(g.type);
                  ui.set({ filters: g.filters });
                }}
              />
            ))}
          </div>
          <ListFilterBar
            filterable={filterable}
            facets={facets}
            filters={ui.filters}
            onChange={setFilter}
            entityPlural={def.many}
            useSuggestionCounts={useSuggestionCounts}
            onClearAll={() => ui.set({ filters: {}, page: 0 })}
            renderPanel={(col, close) => panel(col, close)}
            renderMore={(close) => (
              <FilterMenu
                filterable={filterable}
                filters={ui.filters}
                onChange={setFilter}
                onClose={close}
                renderPanel={(col, back) => panel(col, close, back)}
              />
            )}
          />
          <ListMetaRow
            total={total}
            unfilteredTotal={unfiltered}
            entityPlural={def.many}
            filtered={filtering}
            onClear={() => ui.set({ filters: {}, page: 0 })}
          >
            {filtering && total > 0 && (
              <>
                <Button
                  size="sm"
                  variant="secondary"
                  icon={EyeOff}
                  onClick={() => void hideMatching()}
                >
                  Hide these {total.toLocaleString()}
                </Button>
                <Button size="sm" icon={Sparkles} onClick={() => void toRule()}>
                  Always hide {def.many} like this
                </Button>
              </>
            )}
            <DisplayOptionsMenu
              sortColumns={[
                { id: 'name', label: 'Name' },
                ...BROWSE_COLUMNS[ui.type].map((c) => ({ id: c.id, label: c.label })),
              ]}
              sort={ui.sort?.field ?? 'name'}
              dir={ui.sort?.dir ?? 'asc'}
              onSortChange={(field, dir) => ui.set({ sort: { field, dir }, page: 0 })}
              columns={BROWSE_COLUMNS[ui.type].map((c) => ({
                id: c.id,
                label: c.label,
                visible: visibility[c.id] !== false,
              }))}
              onToggleColumn={(id, visible) => setVisibility((v) => ({ ...v, [id]: visible }))}
            />
          </ListMetaRow>
        </div>
        <div className="min-h-0 flex-1 overflow-auto px-5 pb-4">
          <ListTable
            table={table}
            loading={list.isLoading}
            fetching={list.isFetching && !list.isLoading}
            emptyMessage="Try fewer filters."
            onRowOpen={(row) => ui.openEntry(ui.type, row.original.id)}
            openRowId={ui.entry?.type === ui.type ? String(ui.entry.id) : null}
            rowLabel={(row) => `Open ${row.original.name}`}
            fitColumns={[SLOT]}
            selection={{
              columnId: SLOT,
              isSelected: selection.isSelected,
              toggle: (id, range) => selection.toggle(id, range, pageIds),
              label: (row) => row.original.name,
            }}
          />
          {total > PAGE && (
            <div className="mt-3">
              <Pagination
                page={ui.page + 1}
                pageSize={PAGE}
                total={total}
                onPage={(p) => ui.set({ page: p - 1 })}
              />
            </div>
          )}
        </div>
        <SelectionDock
          count={selectedCount}
          total={total}
          allMatching={selection.allMatching}
          onSelectAll={selection.selectAllMatching}
          onClear={selection.clear}
          actions={
            <>
              <Button
                size="sm"
                variant="secondary"
                icon={EyeOff}
                onClick={async () => decide('hide', await selectedEntries())}
              >
                Hide
              </Button>
              <Button
                size="sm"
                variant="secondary"
                icon={Eye}
                onClick={async () => decide('keep', await selectedEntries())}
              >
                Keep visible
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={async () => decide(null, await selectedEntries())}
              >
                Remove my choice
              </Button>
              <Button
                size="sm"
                variant="ghost"
                icon={PencilLine}
                onClick={async () => setBulkIds((await selectedEntries()).map((e) => e.id))}
              >
                Edit a field…
              </Button>
              {ui.type === 'mob' && (
                <Button
                  size="sm"
                  variant="ghost"
                  icon={MapIcon}
                  onClick={async () => picker.openBulkMap(await selectedEntries())}
                >
                  Add to a map…
                </Button>
              )}
            </>
          }
        />
      </section>
      {ui.entry && (
        <EntryPanel
          key={`${ui.entry.type}:${ui.entry.id}`}
          type={ui.entry.type}
          id={ui.entry.id}
          picker={picker}
        />
      )}
      <LinkPicker state={picker} />
      <BulkEditDialog type={ui.type} ids={bulkIds} onClose={() => setBulkIds(null)} />
    </>
  );
}
