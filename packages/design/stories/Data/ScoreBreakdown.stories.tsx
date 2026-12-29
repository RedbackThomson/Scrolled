import type { Meta, StoryObj } from '@storybook/react';
import { ScoreBreakdown } from '../../src/components/data/ScoreBreakdown';

const meta = {
  title: 'Data/ScoreBreakdown',
  component: ScoreBreakdown,
  tags: ['autodocs'],
  args: {
    title: '72% as good as the best map for this mob',
    rows: [
      { label: 'Kills per minute', value: '18' },
      { label: 'Spawns that are this mob', value: '60%' },
    ],
  },
  decorators: [
    (Story) => (
      <div
        data-surface="tooltip"
        className="bg-card text-card-foreground"
        style={{ display: 'inline-block', padding: 12, borderRadius: 12 }}
      >
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ScoreBreakdown>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithFootnote: Story = {
  args: { footnote: 'Kills per minute assumes base speed.' },
};
export const Unreachable: Story = {
  args: {
    title: '3% as good as the best map for this mob',
    rows: [
      { label: 'Kills per minute', value: '31' },
      { label: 'Spawns that are this mob', value: '100%' },
      { label: 'Hard to reach', value: 'No path from a town', warn: true },
    ],
  },
};
