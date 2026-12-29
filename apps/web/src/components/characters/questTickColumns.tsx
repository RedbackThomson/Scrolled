import type { ColumnDef } from '@tanstack/react-table';
import type { QuestRecord } from '@/db';
import { QuestStatusCell, QuestTickCell } from './QuestTickCells';

export const questDoneColumn: ColumnDef<QuestRecord> = {
  id: 'done',
  header: 'Done',
  enableSorting: false,
  enableHiding: false,
  cell: ({ row }) => <QuestTickCell id={row.original.id} name={row.original.name} />,
};

export const questStatusColumn: ColumnDef<QuestRecord> = {
  id: 'questStatus',
  header: 'Status',
  enableSorting: false,
  enableHiding: false,
  cell: ({ row }) => <QuestStatusCell id={row.original.id} />,
};
