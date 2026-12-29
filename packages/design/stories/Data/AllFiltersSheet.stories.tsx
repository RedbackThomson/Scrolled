import type { Meta, StoryObj } from '@storybook/react';
import { Crown, Flame, Gauge, TrendingUp } from 'lucide-react';
import type { FilterableCol } from '@scrolled/list-filters';
import { AllFiltersSheet } from '../../src/components/data/AllFiltersSheet';
import { FilterValuePanel } from '../../src/components/data/FilterValuePanel';

const COLUMNS: FilterableCol[] = [
  { id: 'level', label: 'Level', type: 'number', icon: Gauge },
  { id: 'isBoss', label: 'Boss', type: 'boolean', icon: Crown },
  { id: 'weakTo', label: 'Weak against', type: 'enum', icon: Flame, enumOptions: ['Fire', 'Ice'] },
  { id: 'exp', label: 'EXP', type: 'number', icon: TrendingUp },
];

const meta = {
  title: 'Data/AllFiltersSheet',
  component: AllFiltersSheet,
  tags: ['autodocs'],
  parameters: { viewport: { defaultViewport: 'mobile1' } },
  args: {
    filterable: COLUMNS,
    facets: [
      { columnId: 'level', label: 'Level', hue: 148 },
      { columnId: 'isBoss', label: 'Boss', hue: 45 },
      { columnId: 'weakTo', label: 'Weak against', hue: 20 },
      { columnId: 'exp', label: 'EXP', hue: 260 },
    ],
    filters: { level: { kind: 'range', min: 30, max: 50 } },
    total: 309,
    entityPlural: 'mobs',
    onClearAll: () => {},
    onClose: () => {},
    renderPanel: (col, onDone) => (
      <FilterValuePanel
        col={col}
        value={undefined}
        onChange={() => {}}
        onClose={onDone}
        counts={{ match: 309, boolean: [12, 297] }}
      />
    ),
    renderMore: () => null,
  },
} satisfies Meta<typeof AllFiltersSheet>;
export default meta;
type Story = StoryObj<typeof meta>;

export const WithOneFilter: Story = {};
export const NoFilters: Story = { args: { filters: {}, total: 1295 } };
