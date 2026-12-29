import type { Table } from '@tanstack/react-table';
import { DisplayOptionsMenu as DisplayOptionsMenuView } from '@scrolled/design';
import type { TableUrlState, TableUrlStatePatch } from './useTableUrlState';

interface DisplayOptionsMenuProps<TData> {
  table: Table<TData>;
  state: TableUrlState;
  setState: (patch: TableUrlStatePatch) => void;
}

function headerLabel(id: string, header: unknown): string {
  if (typeof header === 'string' && header.length > 0) return header;
  return id;
}

/** The design package's display options, read from and written to this list's table. */
export function DisplayOptionsMenu<TData>({
  table,
  state,
  setState,
}: DisplayOptionsMenuProps<TData>) {
  const leaves = table.getAllLeafColumns();
  return (
    <DisplayOptionsMenuView
      sortColumns={leaves
        .filter((c) => c.getCanSort())
        .map((c) => ({ id: c.id, label: headerLabel(c.id, c.columnDef.header) }))}
      sort={state.sort}
      dir={state.dir}
      onSortChange={(sort, dir) => setState({ sort, dir, page: 1 })}
      columns={leaves
        .filter((c) => c.getCanHide())
        .map((c) => ({
          id: c.id,
          label: headerLabel(c.id, c.columnDef.header),
          icon: c.columnDef.meta?.icon,
          visible: c.getIsVisible(),
        }))}
      onToggleColumn={(id, visible) => table.getColumn(id)?.toggleVisibility(visible)}
    />
  );
}
