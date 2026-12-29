import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { Crown, Flame, Gauge, Heart, TextSearch } from 'lucide-react';
import type { ColumnFilter, FilterableCol } from '@scrolled/list-filters';
import { FilterMenu } from '../../src/components/data/FilterMenu';
import { FilterValuePanel } from '../../src/components/data/FilterValuePanel';
import { Popover } from '../../src/components/overlays/Popover';

const COLUMNS: FilterableCol[] = [
  { id: 'name', label: 'Name', type: 'string', icon: TextSearch },
  { id: 'level', label: 'Level', type: 'number', icon: Gauge },
  { id: 'hp', label: 'HP', type: 'number', icon: Heart },
  {
    id: 'isBoss',
    label: 'Boss',
    type: 'boolean',
    icon: Crown,
    booleanLabels: { trueLabel: 'Boss', falseLabel: 'Not a boss' },
  },
  {
    id: 'weakTo',
    label: 'Weak against',
    type: 'enum',
    icon: Flame,
    enumOptions: ['Fire', 'Ice', 'Lightning', 'Poison', 'Holy', 'Dark'],
  },
];

function Demo() {
  const [filters, setFilters] = useState<Record<string, ColumnFilter>>({});
  const change = (id: string, v: ColumnFilter | null) =>
    setFilters(({ [id]: _old, ...rest }) => (v ? { ...rest, [id]: v } : rest));
  return (
    <Popover width={320} className="rounded-[18px]">
      <FilterMenu
        filterable={COLUMNS}
        filters={filters}
        onChange={change}
        onClose={() => {}}
        renderPanel={(col, back) => (
          <FilterValuePanel
            col={col}
            value={filters[col.id]}
            onChange={change}
            onClose={() => {}}
            leading={back}
            counts={{
              match: 1295,
              boolean: [203, 1092],
              enumValues: new Map([
                ['Fire', 138],
                ['Ice', 97],
              ]),
              histogram: {
                min: 1,
                max: 200,
                binWidth: 20,
                bins: [90, 80, 85, 70, 60, 40, 30, 20, 12, 4],
              },
            }}
          />
        )}
      />
    </Popover>
  );
}

const meta = {
  title: 'Data/FilterMenu',
  component: FilterMenu,
  tags: ['autodocs'],
} satisfies Meta<typeof FilterMenu>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    filterable: COLUMNS,
    filters: {},
    onChange: () => {},
    onClose: () => {},
    renderPanel: () => null,
  },
  render: () => <Demo />,
};
