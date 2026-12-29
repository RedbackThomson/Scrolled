import type { Meta, StoryObj } from '@storybook/react';
import { Beeswarm } from '../../src/components/data/Beeswarm';
import { ChartTooltip } from '../../src/components/overlays/ChartTooltip';
import { FOCUS_ID, sampleRows } from './sampleSwarm';

const format = (v: number) => v.toLocaleString(undefined, { maximumFractionDigits: 3 });

const meta = {
  title: 'Data/Beeswarm',
  component: Beeswarm,
  tags: ['autodocs'],
  args: {
    rows: sampleRows(),
    log: true,
    tickSteps: [1, 1.5, 2, 3, 5, 7],
    formatTick: format,
    focusId: FOCUS_ID,
    'aria-label': 'Values compared with their neighbours',
    renderTooltip: (dot, { pinned }) => (
      <ChartTooltip
        title={dot.id === FOCUS_ID ? 'This one' : `Point ${dot.id}`}
        footer={pinned ? <a className="font-semibold underline">Open</a> : undefined}
      >
        <p className="whitespace-nowrap opacity-80">{format(dot.value)} per unit</p>
      </ChartTooltip>
    ),
  },
  argTypes: { onDotClick: { action: 'dot click' } },
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 680 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Beeswarm>;
export default meta;
type Story = StoryObj<typeof meta>;

export const OneRow: Story = {};
export const ExpandedRows: Story = { args: { rows: sampleRows(2) } };
export const Compact: Story = {
  decorators: [
    (Story) => (
      <div style={{ width: 360 }}>
        <Story />
      </div>
    ),
  ],
};
export const HollowFocus: Story = {
  args: {
    rows: sampleRows().map((row) => ({
      ...row,
      dots: row.dots.map((d) => (d.id === FOCUS_ID ? { ...d, hollow: true } : d)),
    })),
  },
};
export const Linear: Story = { args: { log: false, formatTick: (v) => v.toFixed(2) } };
