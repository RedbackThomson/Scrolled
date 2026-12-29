import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { Chip } from '../../src/components/core/Chip';
import { ToggleListItem } from '../../src/components/data/ToggleListItem';

const meta = {
  title: 'Data/ToggleListItem',
  component: ToggleListItem,
  tags: ['autodocs'],
  args: {
    title: 'Unnamed maps',
    subtitle: '669 maps · Hide maps',
    checked: true,
    switchLabel: 'Rule on or off',
    onCheckedChange: () => {},
    onSelect: () => {},
  },
  decorators: [
    (Story) => (
      <div style={{ width: 300 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ToggleListItem>;
export default meta;
type Story = StoryObj<typeof meta>;

export const On: Story = {};
export const Off: Story = { args: { checked: false, subtitle: 'Hide quests' } };
export const Active: Story = { args: { active: true } };
export const WithBadge: Story = { args: { badge: <Chip tone="gold">12 new</Chip> } };

function ListDemo() {
  const [rows, setRows] = useState([
    { id: 'a', title: 'Ended quests', on: true },
    { id: 'b', title: 'Unnamed maps', on: false },
    { id: 'c', title: 'Mobs on no map', on: false },
  ]);
  const [active, setActive] = useState('a');
  return (
    <div className="flex flex-col gap-0.5">
      {rows.map((r) => (
        <ToggleListItem
          key={r.id}
          title={r.title}
          subtitle={r.on ? 'On' : 'Off'}
          checked={r.on}
          switchLabel={`${r.title} on or off`}
          active={active === r.id}
          onSelect={() => setActive(r.id)}
          onCheckedChange={(on) =>
            setRows((all) => all.map((x) => (x.id === r.id ? { ...x, on } : x)))
          }
        />
      ))}
    </div>
  );
}
export const List: Story = { render: () => <ListDemo /> };
