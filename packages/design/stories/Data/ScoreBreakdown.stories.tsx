import type { Meta, StoryObj } from '@storybook/react';
import { ScoreBreakdown } from '../../src/components/data/ScoreBreakdown';

const meta = {
  title: 'Data/ScoreBreakdown',
  component: ScoreBreakdown,
  tags: ['autodocs'],
  args: {
    title: 'Grind score 72',
    subtitle: "Compared with this mob's best map.",
    rows: [
      { label: 'Kills per minute', value: '18.4' },
      { label: 'Share of spawns', value: '60% (12 of 20)' },
      { label: 'Spawn rate', value: '×1.5' },
      { label: 'Reachable on foot', value: 'Yes' },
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
export const Unreachable: Story = {
  args: {
    title: 'Grind score 3',
    rows: [
      { label: 'Kills per minute', value: '31.0' },
      { label: 'Share of spawns', value: '100% (24 of 24)' },
      { label: 'Reachable on foot', value: 'No', warn: true },
    ],
    footnote: "You can't walk here from a town, so it scores far lower.",
  },
};
