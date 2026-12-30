import type { Meta, StoryObj } from '@storybook/react';
import { ScoreBreakdown } from '../../src/components/data/ScoreBreakdown';

const meta = {
  title: 'Data/ScoreBreakdown',
  component: ScoreBreakdown,
  tags: ['autodocs'],
  args: {
    title: '72% grind score',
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
    title: '3% grind score',
    rows: [
      { label: 'Kills per minute', value: '31' },
      { label: 'Spawns that are this mob', value: '100%' },
      { label: 'Hard to reach', value: 'No path from a town', warn: true },
    ],
  },
};

/** Labelled groups, for a card that describes two things, such as a mob and the map it spawns on. */
export const Sections: Story = {
  args: {
    title: 'Blood Reindeer',
    subtitle: 'at Under the Castle Walls 3',
    rows: [],
    sections: [
      {
        heading: 'Mob',
        lead: 'Blood Reindeer gives more EXP for its HP than 27% of mobs near Lvl 141.',
        rows: [
          { label: 'EXP per kill (×3.2)', value: '162,560' },
          { label: 'HP', value: '7,750,000' },
        ],
      },
      {
        heading: 'Map',
        lead: 'Where it scores highest for grinding.',
        rows: [
          { label: 'Kills per minute (estimate)', value: '~10' },
          { label: 'Spawn points', value: '6' },
        ],
      },
    ],
  },
};
