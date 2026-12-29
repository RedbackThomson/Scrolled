import type { Meta, StoryObj } from '@storybook/react';
import { ScoreBadge } from '../../src/components/data/ScoreBadge';
import { ScoreBreakdown } from '../../src/components/data/ScoreBreakdown';

const details = (
  <ScoreBreakdown
    title="72% as good as the best map for this mob"
    rows={[
      { label: 'Kills per minute', value: '18' },
      { label: 'Spawns that are this mob', value: '60%' },
    ]}
  />
);

const meta = {
  title: 'Data/ScoreBadge',
  component: ScoreBadge,
  tags: ['autodocs'],
  args: { value: 72, suffix: '%', label: 'Grind score 72%', align: 'start' },
  argTypes: {
    value: { control: { type: 'range', min: 0, max: 100 } },
    align: { control: 'inline-radio', options: ['start', 'end'] },
  },
  decorators: [
    (Story) => (
      <div style={{ padding: '24px 24px 200px' }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ScoreBadge>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Best: Story = {
  args: { value: 100, best: true, label: 'Grind score 100%, best map' },
};
export const PlainNumber: Story = { args: { suffix: '', label: 'Score 72 of 100' } };
export const WithBreakdown: Story = { args: { details } };
export const Tiers: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
      <ScoreBadge value={100} suffix="%" best label="Best" />
      <ScoreBadge value={84} suffix="%" label="84%" />
      <ScoreBadge value={41} suffix="%" label="41%" />
      <ScoreBadge value={12} suffix="%" label="12%" />
      <ScoreBadge value={1} suffix="%" label="1%" />
    </div>
  ),
};
