import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { Crown, Flame, Gauge, TextSearch, TrendingUp } from 'lucide-react';
import type { ColumnFilter, FacetDef, FilterableCol } from '@scrolled/list-filters';
import { ListFilterBar } from '../../src/components/data/ListFilterBar';
import { FilterMenu } from '../../src/components/data/FilterMenu';
import { FilterValuePanel } from '../../src/components/data/FilterValuePanel';

const COLUMNS: FilterableCol[] = [
  { id: 'name', label: 'Name', type: 'string', icon: TextSearch },
  { id: 'level', label: 'Level', type: 'number', icon: Gauge },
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
  { id: 'exp', label: 'EXP', type: 'number', icon: TrendingUp },
];
const FACETS: FacetDef[] = [
  { columnId: 'level', label: 'Level', hue: 148, level: true },
  { columnId: 'isBoss', label: 'Boss', hue: 45 },
  { columnId: 'weakTo', label: 'Weak against', hue: 20 },
];
const COUNTS = {
  match: 1295,
  boolean: [203, 1092] as const,
  enumValues: new Map([
    ['Fire', 138],
    ['Ice', 97],
  ]),
  histogram: { min: 1, max: 200, binWidth: 20, bins: [90, 80, 85, 70, 60, 40, 30, 20, 12, 4] },
};

function Demo({ initial = {} }: { initial?: Record<string, ColumnFilter> }) {
  const [filters, setFilters] = useState<Record<string, ColumnFilter>>(initial);
  const change = (id: string, v: ColumnFilter | null) =>
    setFilters(({ [id]: _old, ...rest }) => (v ? { ...rest, [id]: v } : rest));
  const panel = (col: FilterableCol, close: () => void, leading?: React.ReactNode) => (
    <FilterValuePanel
      key={col.id}
      col={col}
      value={filters[col.id]}
      onChange={change}
      onClose={close}
      counts={COUNTS}
      facet={FACETS.find((f) => f.columnId === col.id)}
      leading={leading}
      entityPlural="mobs"
    />
  );
  return (
    <div style={{ maxWidth: 1100 }}>
      <ListFilterBar
        filterable={COLUMNS}
        facets={FACETS}
        filters={filters}
        onChange={change}
        entityPlural="mobs"
        onClearAll={() => setFilters({})}
        renderPanel={(col, close) => panel(col, close)}
        renderMore={(close) => (
          <FilterMenu
            filterable={COLUMNS}
            filters={filters}
            onChange={change}
            onClose={close}
            renderPanel={(col, back) => panel(col, close, back)}
          />
        )}
      />
      <pre style={{ marginTop: 16, fontSize: 12 }}>{JSON.stringify(filters, null, 2)}</pre>
    </div>
  );
}

const meta = {
  title: 'Data/ListFilterBar',
  component: ListFilterBar,
  tags: ['autodocs'],
} satisfies Meta<typeof ListFilterBar>;
export default meta;
type Story = StoryObj<typeof meta>;

const args = {
  filterable: COLUMNS,
  facets: FACETS,
  filters: {},
  onChange: () => {},
  entityPlural: 'mobs',
  onClearAll: () => {},
  renderPanel: () => null,
  renderMore: () => null,
};
export const Empty: Story = { args, render: () => <Demo /> };
export const WithFilters: Story = {
  args,
  render: () => (
    <Demo
      initial={{
        level: { kind: 'range', min: 30, max: 50 },
        weakTo: { kind: 'enum', values: ['Fire'] },
        exp: { kind: 'range', min: 100 },
      }}
    />
  ),
};
