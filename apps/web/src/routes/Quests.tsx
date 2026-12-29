import { useMemo } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Switch } from '@scrolled/design';
import { QuestTickContext } from '@/components/characters/questTickContext';
import { QuestStatusCell, QuestTickCell } from '@/components/characters/QuestTickCells';
import { questDoneColumn, questStatusColumn } from '@/components/characters/questTickColumns';
import { QUEST_STATUS_OPTIONS, questStatusLabel } from '@/components/characters/questStatusOptions';
import { useQuestTicks } from '@/hooks/useQuestTicks';
import type { ColumnFilter, QuestRecord } from '@/db';
import {
  DataTable,
  ListFilterContext,
  useColumnFilters,
  useTableUrlState,
} from '@/components/data-table';
import type { FacetDef } from '@/components/data-table/presets';
import { isFilterActive } from '@/components/data-table/filterSummary';
import { TablePageLayout } from '@/components/layout/TablePageLayout';
import { getDbClient } from '@/db';
import { useJobFilterOptions } from '@/hooks/useJobs';
import {
  columns,
  defaultSort,
  defaultVisible,
  mobileCard,
  pinnedColumns,
  facets,
} from './QuestsColumns';

const DEFAULT_PAGE_SIZE = 50;
const NOT_DONE: ColumnFilter = { kind: 'range', min: 0, max: 0 };
const PROGRESS_FILTERS = ['questStatus', 'done'];
// The URL filters are read once, so the progress ones are always known and dropped while no character is active.
const FILTER_COLUMNS = [...columns, questStatusColumn, questDoneColumn];
const PROGRESS_FACETS: readonly FacetDef[] = [
  ...facets,
  { columnId: 'questStatus', label: 'Status', hue: 35 },
  { columnId: 'done', label: 'Done', hue: 160 },
];

export default function Quests() {
  const client = useMemo(() => getDbClient(), []);
  const { state, setState, visibleColumns } = useTableUrlState({
    defaultSort,
    defaultSize: DEFAULT_PAGE_SIZE,
    defaultVisible,
  });
  const jobOptions = useJobFilterOptions({ withAny: true });
  const ticks = useQuestTicks();
  const tracking = ticks.character != null;
  const filterContext = useMemo(
    () => (tracking ? { doneQuestIds: [...ticks.done].sort((a, b) => a - b) } : undefined),
    [tracking, ticks.done],
  );

  const tableColumns = useMemo(() => {
    if (!tracking) return columns;
    const at = columns.findIndex((c) => c.id === 'name') + 1;
    return [...columns.slice(0, at), questStatusColumn, ...columns.slice(at), questDoneColumn];
  }, [tracking]);
  const tablePinned = useMemo(
    () => (tracking ? [...pinnedColumns, 'questStatus', 'done'] : pinnedColumns),
    [tracking],
  );
  const { filters: urlFilters, setFilter, clearAll } = useColumnFilters(FILTER_COLUMNS);
  const filters = useMemo(
    () =>
      tracking
        ? urlFilters
        : Object.fromEntries(
            Object.entries(urlFilters).filter(([id]) => !PROGRESS_FILTERS.includes(id)),
          ),
    [tracking, urlFilters],
  );
  const filtersActive = Object.values(filters).some(isFilterActive);
  const hideDone = tracking && filters.done?.kind === 'range' && filters.done.max === 0;

  const parentsQ = useQuery({
    queryKey: ['db', 'quest-parents'],
    queryFn: () => client.listQuestParents(),
  });

  const questsQ = useQuery({
    queryKey: [
      'db',
      'quests',
      {
        sort: state.sort,
        dir: state.dir,
        page: state.page,
        size: state.size,
        filters,
        filterContext,
      },
    ],
    queryFn: () =>
      client.listQuests({
        orderBy: state.sort,
        dir: state.dir,
        limit: state.size,
        offset: (state.page - 1) * state.size,
        filters,
        context: filterContext,
      }),
    placeholderData: keepPreviousData,
  });

  const rowIds = useMemo(() => (questsQ.data?.rows ?? []).map((q) => q.id), [questsQ.data]);
  const prereqsQ = useQuery({
    queryKey: ['db', 'quest-prerequisites', rowIds],
    queryFn: () => client.getQuestPrerequisitesMany(rowIds),
    enabled: tracking && rowIds.length > 0,
    placeholderData: keepPreviousData,
  });
  const tickContext = useMemo(
    () => ({ ...ticks, prerequisites: prereqsQ.data ?? {} }),
    [ticks, prereqsQ.data],
  );

  const isEmpty = questsQ.data?.total === 0 && !filtersActive;

  return (
    <TablePageLayout
      title="Quests"
      description={
        tracking
          ? `Ticks are saved for ${ticks.character!.name}. Switch character to see theirs.`
          : undefined
      }
      entityPlural="quests"
      isEmpty={isEmpty}
    >
      <ListFilterContext.Provider value={filterContext}>
        <QuestTickContext.Provider value={tickContext}>
          <DataTable
            source="quest"
            characterScope="quest"
            facets={tracking ? PROGRESS_FACETS : facets}
            entityPlural="quests"
            data={questsQ.data?.rows ?? []}
            total={questsQ.data?.total ?? 0}
            columns={tableColumns}
            state={state}
            setState={setState}
            defaultSort={defaultSort}
            visibleColumns={visibleColumns}
            defaultVisible={defaultVisible}
            pinnedColumns={tablePinned}
            rowLinkTo={(q) => `/quests/${q.id}`}
            getRowId={(q) => String(q.id)}
            mobileCard={tracking ? mobileCardWithTick : (row) => mobileCard(row)}
            emptyMessage="No quests found."
            loading={questsQ.isLoading}
            fetching={questsQ.isFetching && !questsQ.isLoading}
            columnFilters={filters}
            onColumnFilterChange={(id, v) => {
              setFilter(id, v);
              setState({ page: 1 });
            }}
            onClearFilters={() => {
              clearAll();
              setState({ page: 1 });
            }}
            entity="quest"
            enumOptions={{
              parent: parentsQ.data ?? [],
              requiredJobs: jobOptions.values,
              questStatus: QUEST_STATUS_OPTIONS,
            }}
            enumLabels={{ requiredJobs: jobOptions.label, questStatus: questStatusLabel }}
            toolbarRightExtra={
              tracking ? (
                <span className="mr-1.5 inline-flex items-center gap-2 text-[13px] font-semibold">
                  Hide completed
                  <Switch
                    checked={hideDone}
                    onChange={(v) => {
                      setFilter('done', v ? NOT_DONE : null);
                      setState({ page: 1 });
                    }}
                    ariaLabel="Hide completed"
                  />
                </span>
              ) : undefined
            }
          />
        </QuestTickContext.Provider>
      </ListFilterContext.Provider>
    </TablePageLayout>
  );
}

function mobileCardWithTick(row: QuestRecord) {
  return (
    <div className="flex items-center gap-2.5">
      {/* The card body ignores taps so they reach the row link; the tick takes its own. */}
      <div className="pointer-events-auto">
        <QuestTickCell id={row.id} name={row.name} />
      </div>
      <div className="min-w-0 flex-1">{mobileCard(row, <QuestStatusCell id={row.id} />)}</div>
    </div>
  );
}
