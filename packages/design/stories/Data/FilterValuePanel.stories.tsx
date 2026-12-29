import type { Meta, StoryObj } from '@storybook/react';
import { Crown, Flame, Gauge, TextSearch } from 'lucide-react';
import type { FilterableCol } from '@scrolled/list-filters';
import { FilterValuePanel } from '../../src/components/data/FilterValuePanel';
import { Popover } from '../../src/components/overlays/Popover';

const ELEMENTS = ['Fire', 'Ice', 'Lightning', 'Poison', 'Holy', 'Dark', 'Physical', 'Heal', 'Wind'];
const level: FilterableCol = { id: 'level', label: 'Level', type: 'number', icon: Gauge };
const element: FilterableCol = {
  id: 'weakTo',
  label: 'Weak against',
  type: 'enum',
  icon: Flame,
  enumOptions: ELEMENTS,
};
const boss: FilterableCol = {
  id: 'isBoss',
  label: 'Boss',
  type: 'boolean',
  icon: Crown,
  booleanLabels: { trueLabel: 'Boss', falseLabel: 'Not a boss' },
};
const name: FilterableCol = { id: 'name', label: 'Name', type: 'string', icon: TextSearch };

const meta = {
  title: 'Data/FilterValuePanel',
  component: FilterValuePanel,
  tags: ['autodocs'],
  args: {
    col: level,
    value: undefined,
    onChange: () => {},
    onClose: () => {},
    entityPlural: 'mobs',
    counts: {
      match: 1295,
      histogram: {
        min: 1,
        max: 200,
        binWidth: 15,
        bins: [90, 80, 85, 88, 70, 60, 55, 40, 45, 30, 28, 12, 20, 4],
      },
    },
    facet: { columnId: 'level', label: 'Level', hue: 148, level: true },
    levelQuickRanges: [
      { label: 'Beginner (0–10)', value: [0, 10] },
      { label: 'First Job (10–30)', value: [10, 30] },
      { label: 'Second Job (30–70)', value: [30, 70] },
    ],
  },
  decorators: [
    (Story) => (
      <Popover width={330} className="rounded-[18px]">
        <Story />
      </Popover>
    ),
  ],
} satisfies Meta<typeof FilterValuePanel>;
export default meta;
type Story = StoryObj<typeof meta>;

export const NumberRange: Story = {};
export const NumberRangeSet: Story = {
  args: { value: { kind: 'range', min: 30, max: 70 }, counts: { ...meta.args.counts, match: 412 } },
};
export const Loading: Story = { args: { counts: { histogramLoading: true } } };
export const Choices: Story = {
  args: {
    col: element,
    facet: undefined,
    value: { kind: 'enum', values: ['Fire'] },
    counts: { match: 138, enumValues: new Map(ELEMENTS.map((e, i) => [e, (i * 37) % 140])) },
  },
};
export const YesOrNo: Story = {
  args: { col: boss, facet: undefined, counts: { match: 1295, boolean: [203, 1092] } },
};
export const Text: Story = { args: { col: name, facet: undefined, counts: { match: 1295 } } };
