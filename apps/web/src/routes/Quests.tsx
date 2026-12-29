import { useMemo } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { parseAsBoolean, useQueryState } from 'nuqs';
import { Switch } from '@scrolled/design';
import { QuestTickContext } from '@/components/characters/questTickContext';
import { QuestStatusCell, QuestTickCell } from '@/components/characters/QuestTickCells';
import { questDoneColumn, questStatusColumn } from '@/components/characters/questTickColumns';
import { useQuestTicks } from '@/hooks/useQuestTicks';
import type { QuestRecord } from '@/db';
import { DataTable, useColumnFilters, useTableUrlState } from '@/components/data-table';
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

export default function Quests() {
  const client = useMemo(() => getDbClient(), []);
  const { state, setState, visibleColumns } = useTableUrlState({
    defaultSort,
    defaultSize: DEFAULT_PAGE_SIZE,
    defaultVisible,
  });
  const { filters, setFilter, clearAll, active: filtersActive } = useColumnFilters(columns);

  const jobOptions = useJobFilterOptions({ withAny: true });
  const ticks = useQuestTicks();
  const tracking = ticks.character != null;
  const [hideDone, setHideDone] = useQueryState(
    'hideDone',
    parseAsBoolean.withDefault(false).withOptions({ clearOnDefault: true, history: 'replace' }),
  );
  const excludeIds = useMemo(
    () => (tracking && hideDone ? [...ticks.done] : undefined),
    [tracking, hideDone, ticks.done],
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
        excludeIds,
      },
    ],
    queryFn: () =>
      client.listQuests({
        orderBy: state.sort,
        dir: state.dir,
        limit: state.size,
        offset: (state.page - 1) * state.size,
        filters,
        excludeIds,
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
      <QuestTickContext.Provider value={tickContext}>
        <DataTable
          source="quest"
          characterScope="quest"
          facets={facets}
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
          enumOptions={{ parent: parentsQ.data ?? [], requiredJobs: jobOptions.values }}
          enumLabels={{ requiredJobs: jobOptions.label }}
          toolbarRightExtra={
            tracking ? (
              <span className="mr-1.5 inline-flex items-center gap-2 text-[13px] font-semibold">
                Hide completed
                <Switch
                  checked={hideDone}
                  onChange={(v) => {
                    void setHideDone(v);
                    setState({ page: 1 });
                  }}
                  ariaLabel="Hide completed"
                />
              </span>
            ) : undefined
          }
        />
      </QuestTickContext.Provider>
    </TablePageLayout>
  );
}

function mobileCardWithTick(row: QuestRecord) {
  return (
    <div className="flex items-center gap-2.5">
      <QuestTickCell id={row.id} name={row.name} />
      <div className="min-w-0 flex-1">{mobileCard(row, <QuestStatusCell id={row.id} />)}</div>
    </div>
  );
}
