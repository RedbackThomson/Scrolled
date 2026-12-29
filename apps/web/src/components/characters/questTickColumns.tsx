import type { ColumnDef } from '@tanstack/react-table';
import { CircleCheck, Lock } from 'lucide-react';
import type { QuestRecord } from '@/db';
import { QuestStatusCell, QuestTickCell } from './QuestTickCells';

export const questDoneColumn: ColumnDef<QuestRecord> = {
  id: 'done',
  header: 'Done',
  enableSorting: false,
  enableHiding: false,
  meta: {
    filter: 'boolean',
    booleanLabels: { trueLabel: 'Done', falseLabel: 'Not done' },
    icon: CircleCheck,
  },
  cell: ({ row }) => <QuestTickCell id={row.original.id} name={row.original.name} />,
};

export const questStatusColumn: ColumnDef<QuestRecord> = {
  id: 'questStatus',
  header: 'Status',
  enableSorting: false,
  enableHiding: false,
  meta: { filter: 'enum', icon: Lock },
  cell: ({ row }) => <QuestStatusCell id={row.original.id} />,
};
