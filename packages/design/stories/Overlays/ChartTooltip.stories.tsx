import type { Meta, StoryObj } from '@storybook/react';
import { Ghost, Sparkles } from 'lucide-react';
import { ChartTooltip } from '../../src/components/overlays/ChartTooltip';
import { SlotTile } from '../../src/components/entity/SlotTile';

const meta = {
  title: 'Overlays/ChartTooltip',
  component: ChartTooltip,
  tags: ['autodocs'],
  args: {
    media: <SlotTile icon={Ghost} tint="mob" size={44} />,
    title: 'Frost Wisp',
    children: (
      <>
        <p className="flex gap-3 whitespace-nowrap opacity-80">
          <span>Lvl 45</span>
          <span>7,800 HP</span>
          <span>1,056 EXP</span>
        </p>
        <p className="flex gap-3 whitespace-nowrap">
          <span className="opacity-80">0.135 EXP/HP</span>
          <span className="font-semibold">Top 9%</span>
        </p>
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
