import type { Meta, StoryObj } from '@storybook/react';
import { Ghost, Sparkles } from 'lucide-react';
import { ChartTooltip } from '../../src/components/overlays/ChartTooltip';
import { SlotTile } from '../../src/components/entity/SlotTile';
import { FactList } from '../../src/components/data/FactList';

const meta = {
  title: 'Overlays/ChartTooltip',
  component: ChartTooltip,
  tags: ['autodocs'],
  args: {
    media: <SlotTile icon={Ghost} tint="mob" size={44} />,
    title: 'Frost Wisp',
    children: (
      <>
        <FactList
          rows={[
            { label: 'Level', value: '45' },
            { label: 'HP', value: '7,800' },
            { label: 'EXP', value: '1,056' },
            { label: 'EXP per HP', value: '0.135' },
          ]}
        />
        <p className="mt-1.5 font-semibold">Top 9% for EXP per HP</p>
      </>
    ),
  },
  decorators: [
    (Story) => (
      <div style={{ width: 224 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ChartTooltip>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithAdornment: Story = {
  args: {
    titleAdornment: (
      <Sparkles className="h-3 w-3 shrink-0 text-[var(--gold)]" aria-label="Highlighted" />
    ),
  },
};
export const WithLink: Story = {
  args: { footer: <a className="font-semibold underline">Open Frost Wisp</a> },
};
export const NoMedia: Story = { args: { media: undefined } };
