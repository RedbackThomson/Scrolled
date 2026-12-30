import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { getCoreRowModel, useReactTable, type ColumnDef } from '@tanstack/react-table';
import { Skull } from 'lucide-react';
import { ListTable } from '../../src/components/data/ListTable';
import { SlotTile } from '../../src/components/entity/SlotTile';

interface Mob {
  id: number;
  name: string;
  level: number;
  hp: number;
}
const ROWS: Mob[] = [
  { id: 100100, name: 'Snail', level: 1, hp: 8 },
  { id: 100101, name: 'Blue Snail', level: 2, hp: 15 },
  { id: 120100, name: 'Shroom', level: 2, hp: 20 },
  { id: 130100, name: 'Stump', level: 4, hp: 40 },
];
const COLUMNS: ColumnDef<Mob>[] = [
  { id: 'icon', header: '', cell: () => <SlotTile icon={Skull} tint="mob" size={36} /> },
  { id: 'name', accessorKey: 'name', header: 'Name' },
  { id: 'level', accessorKey: 'level', header: 'Level' },
  { id: 'hp', accessorKey: 'hp', header: 'HP', cell: (c) => c.getValue<number>().toLocaleString() },
];

function Demo({ data = ROWS, loading = false, selectable = false, openable = false, fit = false }) {
  const [open, setOpen] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set(['100101']));
  const table = useReactTable({
    data,
    columns: COLUMNS,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (r) => String(r.id),
  });
  return (
    <ListTable
      table={table}
      loading={loading}
      emptyMessage="Try fewer filters."
      onRowOpen={openable ? (row) => setOpen(row.id) : undefined}
      openRowId={open}
      rowLabel={(row) => `Open ${row.original.name}`}
      fitColumns={fit ? ['icon'] : undefined}
      selection={
        selectable
          ? {
              columnId: 'icon',
              isSelected: (id) => picked.has(id),
              toggle: (id) =>
                setPicked((s) => {
                  const n = new Set(s);
                  if (n.has(id)) n.delete(id);
                  else n.add(id);
                  return n;
                }),
              label: (row) => row.original.name,
            }
          : undefined
      }
    />
  );
}

const meta = {
  title: 'Data/ListTable',
  component: ListTable,
  tags: ['autodocs'],
} satisfies Meta<typeof ListTable>;
export default meta;
type Story = StoryObj<typeof meta>;

const args = { table: undefined as never };
export const Rows: Story = { args, render: () => <Demo /> };
export const Selectable: Story = { args, render: () => <Demo selectable /> };
export const Loading: Story = { args, render: () => <Demo data={[]} loading /> };
export const Empty: Story = { args, render: () => <Demo data={[]} /> };
export const OpensInPlace: Story = { args, render: () => <Demo openable selectable /> };
export const NarrowSpriteColumn: Story = {
  args,
  render: () => <Demo openable selectable fit />,
};
