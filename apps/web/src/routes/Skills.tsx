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
} from './SkillsColumns';

const DEFAULT_PAGE_SIZE = 50;

export default function Skills() {
  const client = useMemo(() => getDbClient(), []);
  const { state, setState, visibleColumns } = useTableUrlState({
    defaultSort,
    defaultSize: DEFAULT_PAGE_SIZE,
    defaultVisible,
  });
  const { filters, setFilter, clearAll, active: filtersActive } = useColumnFilters(columns);

  const jobOptions = useJobFilterOptions();

  const skillsQ = useQuery({
    queryKey: [
      'db',
      'skills',
      {
        sort: state.sort,
        dir: state.dir,
        page: state.page,
        size: state.size,
        filters,
      },
    ],
    queryFn: () =>
      client.listSkills({
        orderBy: state.sort,
        dir: state.dir,
        limit: state.size,
        offset: (state.page - 1) * state.size,
        filters,
      }),
    placeholderData: keepPreviousData,
  });

  const isEmpty = skillsQ.data?.total === 0 && !filtersActive;

  return (
    <TablePageLayout title="Skills" entityPlural="skills" isEmpty={isEmpty}>
      <DataTable
        source="skill"
        characterScope="skill"
        facets={facets}
        entityPlural="skills"
        data={skillsQ.data?.rows ?? []}
        total={skillsQ.data?.total ?? 0}
        columns={columns}
        state={state}
        setState={setState}
        defaultSort={defaultSort}
        visibleColumns={visibleColumns}
        defaultVisible={defaultVisible}
        pinnedColumns={pinnedColumns}
        rowLinkTo={(s) => `/skills/${s.id}`}
        getRowId={(s) => String(s.id)}
        mobileCard={mobileCard}
        emptyMessage="No skills found."
        loading={skillsQ.isLoading}
        fetching={skillsQ.isFetching && !skillsQ.isLoading}
        columnFilters={filters}
        onColumnFilterChange={(id, v) => {
          setFilter(id, v);
          setState({ page: 1 });
        }}
        onClearFilters={() => {
          clearAll();
          setState({ page: 1 });
        }}
        entity="skill"
        enumOptions={{ jobId: jobOptions.values }}
        enumLabels={{ jobId: jobOptions.label }}
      />
    </TablePageLayout>
  );
}
