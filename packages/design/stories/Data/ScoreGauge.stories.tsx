import { useRef } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { ScoreGauge } from '../../src/components/data/ScoreGauge';
import { ScoreBreakdown } from '../../src/components/data/ScoreBreakdown';

const VALUES = [0, 25, 55, 92, 100];

const meta = {
  title: 'Data/ScoreGauge',
  component: ScoreGauge,
  tags: ['autodocs'],
  args: { value: 72, size: 'sm', label: 'Grind score 72%', align: 'start' },
  argTypes: {
    value: { control: { type: 'range', min: 0, max: 100 } },
    size: { control: 'inline-radio', options: ['sm', 'md', 'lg'] },
    align: { control: 'inline-radio', options: ['start', 'end'] },
  },
  decorators: [
    (Story) => (
      <div style={{ padding: '24px 24px 200px' }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ScoreGauge>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithBreakdown: Story = {
  args: {
    details: (
      <ScoreBreakdown
        title="72% grind score"
        rows={[
          { label: 'Kills per minute', value: '18' },
          { label: 'Spawns that are this mob', value: '60%' },
        ]}
      />
    ),
  },
};

/** Every size at the key values, light and dark. The last column is the best map. */
export const Values: Story = {
  globals: { theme: 'side-by-side' },
  render: () => (
    <div style={{ display: 'grid', gap: 14 }}>
      {(['sm', 'md', 'lg'] as const).map((size) => (
        <div key={size} style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
          {VALUES.map((v) => (
            <ScoreGauge
              key={v}
              value={v}
              size={size}
              best={v === 100}
              label={`Grind score ${v}%`}
            />
          ))}
        </div>
      ))}
    </div>
  ),
};

/** How a column of row-size gauges lines up in a list. */
export const InAList: Story = {
  globals: { theme: 'side-by-side' },
  render: () => (
    <ul style={{ listStyle: 'none', padding: 0, margin: 0, width: 280 }}>
      {[
        ['Mushroom Hill', 100, true],
        ['Quiet Meadow', 84, false],
        ['Old Mine', 41, false],
        ['Windy Cliff', 7, false],
      ].map(([name, v, best]) => (
        <li
          key={name as string}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            minHeight: 46,
            font: '600 13.5px var(--font-body)',
          }}
        >
          {name}
          <ScoreGauge value={v as number} best={best as boolean} label={`Grind score ${v}%`} />
        </li>
      ))}
    </ul>
  ),
};

function RowWithDetails({ name, value }: { name: string; value: number }) {
  const rowRef = useRef<HTMLLIElement>(null);
  return (
    <li
      ref={rowRef}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        minHeight: 46,
        font: '600 13.5px var(--font-body)',
      }}
    >
      {name}
      <ScoreGauge
        value={value}
        label={`This map is ${value}% as good as Wild Boar's top map`}
        anchorRef={rowRef}
        details={
          <ScoreBreakdown
            title={`This map is ${value}% as good as Wild Boar's top map`}
            rows={[
              { label: 'Kills per minute', value: '18' },
              { label: 'Spawns that are this mob', value: '60%' },
            ]}
          />
        }
      />
    </li>
  );
}

/** With `anchorRef`, the details open beside the row so the rows below stay visible. */
export const DetailsBesideTheRow: Story = {
  render: () => (
    <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 0 320px', width: 280 }}>
      <RowWithDetails name="Quiet Meadow" value={84} />
      <RowWithDetails name="Old Mine" value={41} />
      <RowWithDetails name="Windy Cliff" value={7} />
    </ul>
  ),
};
