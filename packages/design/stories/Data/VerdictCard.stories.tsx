import type { Meta, StoryObj } from '@storybook/react';
import { Sparkles, TriangleAlert } from 'lucide-react';
import { Beeswarm } from '../../src/components/data/Beeswarm';
import { ChartLegend } from '../../src/components/data/ChartLegend';
import { VerdictCard } from '../../src/components/data/VerdictCard';
import { Chip } from '../../src/components/core/Chip';
import { FOCUS_ID, sampleRows } from './sampleSwarm';

const chart = (
  <>
    <Beeswarm
      rows={sampleRows()}
      log
      formatTick={(v) => v.toLocaleString(undefined, { maximumFractionDigits: 3 })}
      focusId={FOCUS_ID}
      aria-label="Values compared with their neighbours"
    />
    <ChartLegend
      items={[
        { swatch: 'focus', label: 'This one' },
        { swatch: 'peer', label: '42 compared' },
      ]}
      trailing="Value per unit"
    />
  </>
);

const meta = {
  title: 'Data/VerdictCard',
  component: VerdictCard,
  tags: ['autodocs'],
  args: {
    verdict: 'Much more efficient',
    summary: (
      <>
        <span className="text-foreground font-semibold">Top 9%</span> for value per unit at Lvl
        17–27.
      </>
    ),
    children: chart,
  },
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 720 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof VerdictCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithBadge: Story = {
  args: {
    badges: (
      <Chip tone="gold" icon={Sparkles}>
        Unusually rewarding
      </Chip>
    ),
  },
};
export const NotRanked: Story = {
  args: {
    verdict: 'Not compared',
    summary: 'Its stats are unusual for its level, like a quest object, so it isn’t ranked.',
    badges: (
      <Chip tone="neutral" icon={TriangleAlert}>
        Unusual stats
      </Chip>
    ),
  },
};
export const Embedded: Story = { args: { embedded: true } };
export const HeadlineOnly: Story = { args: { children: undefined } };
