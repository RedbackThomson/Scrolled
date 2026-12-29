import { useMemo } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { DataTable, useColumnFilters, useTableUrlState } from '@/components/data-table';
import { TablePageLayout } from '@/components/layout/TablePageLayout';
import { getDbClient } from '@/db';
import { ChainProgressContext } from '@/components/characters/chainProgressContext';
import { chainProgressColumn } from '@/components/characters/chainProgressColumn';
import { useActiveCharacter } from '@/hooks/useCharacters';
import { useDoneQuestIds } from '@/hooks/useQuestTicks';
import {
  columns,
  defaultSort,
  defaultVisible,
  mobileCard,
  pinnedColumns,
  facets,
} from './QuestChainsColumns';

const DEFAULT_PAGE_SIZE = 50;

export default function QuestChains() {
  const client = useMemo(() => getDbClient(), []);
  const { state, setState, visibleColumns } = useTableUrlState({
    defaultSort,
    defaultSize: DEFAULT_PAGE_SIZE,
    defaultVisible,
  });
  const { filters, setFilter, clearAll, active: filtersActive } = useColumnFilters(columns);

  const parentsQ = useQuery({
    queryKey: ['db', 'quest-chain-parents'],
    queryFn: () => client.listQuestChainParents(),
  });

  const chainsQ = useQuery({
    queryKey: [
      'db',
      'quest-chains',
      {
        sort: state.sort,
        dir: state.dir,
        page: state.page,
        size: state.size,
        filters,
      },
    ],
    queryFn: () =>
      client.listQuestChains({
        orderBy: state.sort,
        dir: state.dir,
        limit: state.size,
        offset: (state.page - 1) * state.size,
        filters,
      }),
    placeholderData: keepPreviousData,
  });

  const { character } = useActiveCharacter();
  const done = useDoneQuestIds(character);
  const chainIds = useMemo(() => (chainsQ.data?.rows ?? []).map((c) => c.id), [chainsQ.data]);
  const membersQ = useQuery({
    queryKey: ['db', 'quest-chain-members', chainIds],
    queryFn: () => client.getQuestChainMemberIds(chainIds),
    enabled: character != null && chainIds.length > 0,
    placeholderData: keepPreviousData,
  });
  const progress = useMemo(() => ({ done, members: membersQ.data ?? {} }), [done, membersQ.data]);
  const tableColumns = useMemo(() => {
    if (!character) return columns;
    const at = columns.findIndex((c) => c.id === 'name') + 1;
    return [...columns.slice(0, at), chainProgressColumn, ...columns.slice(at)];
  }, [character]);
  const tablePinned = useMemo(
    () => (character ? [...pinnedColumns, 'progress'] : pinnedColumns),
    [character],
  );

  const isEmpty = chainsQ.data?.total === 0 && !filtersActive;

  return (
    <TablePageLayout title="Quest Chains" entityPlural="quest chains" isEmpty={isEmpty}>
      <ChainProgressContext.Provider value={progress}>
        <DataTable
          source="questChain"
          facets={facets}
          entityPlural="quest chains"
          data={chainsQ.data?.rows ?? []}
          total={chainsQ.data?.total ?? 0}
          columns={tableColumns}
          state={state}
          setState={setState}
          defaultSort={defaultSort}
          visibleColumns={visibleColumns}
          defaultVisible={defaultVisible}
          pinnedColumns={tablePinned}
          rowLinkTo={(c) => `/quest-chains/${c.id}`}
          getRowId={(c) => String(c.id)}
          mobileCard={mobileCard}
          emptyMessage="No quest chains found."
          loading={chainsQ.isLoading}
          fetching={chainsQ.isFetching && !chainsQ.isLoading}
          columnFilters={filters}
          onColumnFilterChange={(id, v) => {
            setFilter(id, v);
            setState({ page: 1 });
          }}
          onClearFilters={() => {
            clearAll();
            setState({ page: 1 });
          }}
          entity="questChain"
          enumOptions={{ parent: parentsQ.data ?? [] }}
        />
      </ChainProgressContext.Provider>
    </TablePageLayout>
  );
}
