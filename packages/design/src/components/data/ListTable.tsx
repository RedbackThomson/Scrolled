import type { ReactNode } from 'react';
import { flexRender, type Row, type Table as TanTable } from '@tanstack/react-table';
import { SearchX } from 'lucide-react';
import { EmptyState } from '../feedback/EmptyState';
import { Skeleton } from '../feedback/Skeleton';
import { SelectableSlot } from './SelectableSlot';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './Table';

export interface ListTableProps<TData> {
  table: TanTable<TData>;
  /** First load: rows of skeleton until data arrives */
  loading?: boolean;
  /** A refetch is under way; rows dim until it lands */
  fetching?: boolean;
  emptyMessage?: ReactNode;
  /** Covers each row's first cell, e.g. a link to the entry; the row stays readable above it */
  rowOverlay?: (row: Row<TData>) => ReactNode;
  /** Rows can be picked by their sprite cell */
  selection?: {
    /** The column whose cell becomes the pick target */
    columnId: string;
    isSelected: (rowId: string) => boolean;
    toggle: (rowId: string, range: boolean) => void;
    label: (row: Row<TData>) => string;
  };
}

/** A list page's table: column headers, rows, loading and empty states, and sprite selection. */
export function ListTable<TData>({
  table,
  loading,
  fetching,
  emptyMessage,
  rowOverlay,
  selection,
}: ListTableProps<TData>) {
  const rows = table.getRowModel().rows;
  const columnCount = table.getVisibleLeafColumns().length;
  return (
    <Table>
      <TableHeader>
        {table.getHeaderGroups().map((group) => (
          <TableRow key={group.id} className="hover:bg-transparent">
            {group.headers.map((header) => {
              if (header.isPlaceholder) return <TableHead key={header.id} />;
              return (
                <TableHead key={header.id}>
                  {flexRender(header.column.columnDef.header, header.getContext())}
                </TableHead>
              );
            })}
          </TableRow>
        ))}
      </TableHeader>
      <TableBody className={fetching ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
        {loading && rows.length === 0 ? (
          <TableRow className="hover:bg-transparent">
            <TableCell colSpan={columnCount} className="p-3" role="status">
              <span className="sr-only">Loading…</span>
              <Skeleton rows={6} />
            </TableCell>
          </TableRow>
        ) : rows.length === 0 ? (
          <TableRow className="hover:bg-transparent">
            <TableCell colSpan={columnCount}>
              <EmptyState icon={SearchX} title="No results" body={emptyMessage} />
            </TableCell>
          </TableRow>
        ) : (
          rows.map((row) => {
            const selected = selection?.isSelected(row.id) ?? false;
            return (
              <TableRow
                key={row.id}
                className={
                  selected
                    ? 'relative bg-[var(--accent-glow)] hover:bg-[var(--accent-glow)]'
                    : 'relative'
                }
              >
                {row.getVisibleCells().map((cell, idx) => (
                  <TableCell key={cell.id}>
                    {idx === 0 && rowOverlay?.(row)}
                    <span className="relative">
                      {selection && cell.column.id === selection.columnId ? (
                        <SelectableSlot
                          tile={flexRender(cell.column.columnDef.cell, cell.getContext())}
                          size={36}
                          selected={selected}
                          label={selection.label(row)}
                          onToggle={(e) => selection.toggle(row.id, e.shiftKey)}
                        />
                      ) : (
                        flexRender(cell.column.columnDef.cell, cell.getContext())
                      )}
                    </span>
                  </TableCell>
                ))}
              </TableRow>
            );
          })
        )}
      </TableBody>
    </Table>
  );
}
