import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { ChoiceList, type ChoiceOption } from '../../src/components/forms/ChoiceList';

const meta = {
  title: 'Forms/ChoiceList',
  component: ChoiceList,
  tags: ['autodocs'],
  args: { label: 'Choice', options: [], value: [], onChange: () => {} },
  decorators: [
    (Story) => (
      <div style={{ width: 300 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ChoiceList>;
export default meta;
type Story = StoryObj<typeof meta>;

const AREAS: ChoiceOption[] = ['Henesys', 'Ellinia', 'Perion', 'Kerning City', 'Sleepywood'].map(
  (v, i) => ({ value: v, label: v, hint: String(40 - i * 7) }),
);
const JOBS: ChoiceOption[] = [
  ['100', 'Warrior', 'Warrior'],
  ['110', 'Fighter', 'Warrior'],
  ['120', 'Page', 'Warrior'],
  ['200', 'Magician', 'Magician'],
  ['210', 'Wizard (Fire, Poison)', 'Magician'],
  ['300', 'Bowman', 'Bowman'],
  ['400', 'Thief', 'Thief'],
].map(([value, label, group]) => ({ value: value!, label: label!, group }));

function Controlled(
  props: Omit<Parameters<typeof ChoiceList>[0], 'value' | 'onChange'> & {
    initial: string[];
  },
) {
  const { initial, ...rest } = props;
  const [value, setValue] = useState(initial);
  return <ChoiceList {...rest} value={value} onChange={setValue} />;
}

export const Single: Story = {
  render: () => <Controlled label="Area" options={AREAS} initial={['Perion']} />,
};
export const SingleOrNew: Story = {
  render: () => <Controlled label="Area" options={AREAS} initial={[]} allowNew />,
};
export const MultipleGrouped: Story = {
  render: () => (
    <Controlled label="Jobs" options={JOBS} initial={['110']} multiple emptyLabel="Any job" />
  ),
};

function Searched() {
  const [q, setQ] = useState('');
  const [value, setValue] = useState<string[]>([]);
  const hits = q ? AREAS.filter((a) => a.label.toLowerCase().includes(q.toLowerCase())) : [];
  return (
    <ChoiceList
      label="NPC"
      options={hits}
      value={value}
      onChange={setValue}
      query={q}
      onQueryChange={setQ}
      placeholder="Search NPCs"
    />
  );
}

export const SearchedElsewhere: Story = { render: () => <Searched /> };
