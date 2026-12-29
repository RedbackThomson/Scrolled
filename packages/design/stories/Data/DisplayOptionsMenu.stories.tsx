import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { Gauge, Heart, TrendingUp } from 'lucide-react';
import { DisplayOptionsMenu } from '../../src/components/data/DisplayOptionsMenu';

function Demo() {
  const [sort, setSort] = useState({ sort: 'level', dir: 'asc' as 'asc' | 'desc' });
  const [visible, setVisible] = useState<Record<string, boolean>>({
    level: true,
    hp: true,
    exp: false,
  });
  return (
    <div style={{ display: 'flex', justifyContent: 'flex-end', padding: 24, width: 420 }}>
      <DisplayOptionsMenu
        sortColumns={[
          { id: 'name', label: 'Name' },
          { id: 'level', label: 'Level' },
          { id: 'hp', label: 'HP' },
        ]}
        sort={sort.sort}
        dir={sort.dir}
        onSortChange={(s, dir) => setSort({ sort: s, dir })}
        columns={[
          { id: 'level', label: 'Level', icon: Gauge, visible: !!visible.level },
          { id: 'hp', label: 'HP', icon: Heart, visible: !!visible.hp },
          { id: 'exp', label: 'EXP', icon: TrendingUp, visible: !!visible.exp },
        ]}
        onToggleColumn={(id, v) => setVisible((s) => ({ ...s, [id]: v }))}
      />
    </div>
  );
}

const meta = {
  title: 'Data/DisplayOptionsMenu',
  component: DisplayOptionsMenu,
  tags: ['autodocs'],
} satisfies Meta<typeof DisplayOptionsMenu>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    sortColumns: [],
    sort: '',
    dir: 'asc',
    onSortChange: () => {},
    columns: [],
    onToggleColumn: () => {},
  },
  render: () => <Demo />,
};
