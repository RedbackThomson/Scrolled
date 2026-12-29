import type { ColumnDef } from '@tanstack/react-table';
import type { QuestChainListRow } from '@/db';
import { ChainProgressCell } from './ChainProgressCell';

export const chainProgressColumn: ColumnDef<QuestChainListRow> = {
  id: 'progress',
  header: 'Progress',
  enableSorting: false,
  enableHiding: false,
  cell: ({ row }) => <ChainProgressCell chainId={row.original.id} />,
};
