import type { Meta, StoryObj } from '@storybook/react';
import { FactList } from '../../src/components/data/FactList';

const meta = {
  title: 'Data/FactList',
  component: FactList,
  tags: ['autodocs'],
  args: {
    rows: [
      { label: 'Level', value: '45' },
      { label: 'HP', value: '7,800' },
      { label: 'EXP', value: '1,056' },
    ],
  },
  decorators: [
    (Story) => (
      <div style={{ width: 224, font: '500 12.5px var(--font-body)' }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof FactList>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithWarning: Story = {
  args: {
    rows: [
      { label: 'Kills per minute', value: '14' },
      { label: 'Hard to reach', value: 'No path from a town', warn: true },
    ],
  },
};

/** In a dark tooltip surface the tokens re-point. */
export const OnATooltip: Story = {
  decorators: [
    (Story) => (
      <div
        data-surface="tooltip"
        style={{
          background: 'var(--surface-tooltip)',
          padding: 12,
          borderRadius: 12,
        }}
      >
        <Story />
      </div>
    ),
  ],
};
