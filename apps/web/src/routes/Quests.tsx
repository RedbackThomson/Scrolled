import { useMemo } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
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
      },
    ],
    queryFn: () =>
      client.listQuests({
        orderBy: state.sort,
        dir: state.dir,
        limit: state.size,
        offset: (state.page - 1) * state.size,
        filters,
      }),
    placeholderData: keepPreviousData,
  });

  const isEmpty = questsQ.data?.total === 0 && !filtersActive;

  return (
    <TablePageLayout title="Quests" entityPlural="quests" isEmpty={isEmpty}>
      <DataTable
        source="quest"
        characterScope="quest"
        facets={facets}
        entityPlural="quests"
        data={questsQ.data?.rows ?? []}
        total={questsQ.data?.total ?? 0}
        columns={columns}
        state={state}
        setState={setState}
        defaultSort={defaultSort}
        visibleColumns={visibleColumns}
        defaultVisible={defaultVisible}
        pinnedColumns={pinnedColumns}
        rowLinkTo={(q) => `/quests/${q.id}`}
        getRowId={(q) => String(q.id)}
        mobileCard={mobileCard}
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
      />
    </TablePageLayout>
  );
}
