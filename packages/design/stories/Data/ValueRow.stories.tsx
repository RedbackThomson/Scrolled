import type { Meta, StoryObj } from '@storybook/react';
import { ScrollText } from 'lucide-react';
import { ValueRow } from '../../src/components/data/ValueRow';
import { SlotTile } from '../../src/components/entity/SlotTile';
import { TickButton } from '../../src/components/forms/TickButton';
import { Chip } from '../../src/components/core/Chip';
import { ScoreBreakdown } from '../../src/components/data/ScoreBreakdown';

const meta = {
  title: 'Data/ValueRow',
  component: ValueRow,
  tags: ['autodocs'],
  args: {
    leading: <SlotTile icon={ScrollText} hue={295} size={32} />,
    title: 'Fool’s Gold',
    subtitle: 'Lvl 40 · Rowen',
    value: '50,000',
    valueLabel: 'EXP',
  },
  decorators: [
    (Story) => (
      <ul style={{ width: 420, listStyle: 'none', padding: 0, marginLeft: 'auto' }}>
        <Story />
      </ul>
    ),
  ],
} satisfies Meta<typeof ValueRow>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithBadgeAndTick: Story = {
  args: {
    title: (
      <>
        <span className="truncate">The Lost Key</span>
        <Chip tone="accent">Next in chain</Chip>
      </>
    ),
    trailing: <TickButton checked={false} onChange={() => {}} label="Mark done" />,
  },
};
export const Ratio: Story = {
  args: {
    title: 'Stone Golem',
    subtitle: 'Lvl 55 · Excavation Site',
    value: '0.11',
    valueLabel: 'EXP per HP',
  },
};

/** The value opens a card on hover, focus or tap, beside the row so the row stays readable. */
export const WithDetails: Story = {
  args: {
    title: 'Blood Reindeer Lvl 141',
    subtitle: 'Under the Castle Walls 3',
    value: '162,560',
    valueLabel: 'EXP per kill ×3.2',
    detailsLabel: 'Details for Blood Reindeer',
    details: (
      <ScoreBreakdown
        title="Blood Reindeer"
        sections={[
          {
            heading: 'Mob',
            lead: 'Blood Reindeer gives more EXP for its HP than 27% of mobs near Lvl 141.',
            rows: [{ label: 'HP', value: '7,750,000' }],
          },
          {
            heading: 'Map',
            rows: [{ label: 'Kills per minute (estimate)', value: '~10' }],
          },
        ]}
      />
    ),
  },
};
