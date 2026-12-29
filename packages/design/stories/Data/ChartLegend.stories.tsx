import type { Meta, StoryObj } from '@storybook/react';
import { HelpCircle } from 'lucide-react';
import { ChartLegend } from '../../src/components/data/ChartLegend';

const meta = {
  title: 'Data/ChartLegend',
  component: ChartLegend,
  tags: ['autodocs'],
  args: {
    items: [
      { swatch: 'focus', label: 'Frost Wisp' },
      { swatch: 'peer', label: '43 compared' },
      { swatch: 'muted', label: 'Other levels' },
      { swatch: 'hollow', label: 'Unusual stats, not counted' },
    ],
    trailing: (
      <>
        EXP per HP
        <HelpCircle className="h-3 w-3" />
      </>
    ),
  },
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 640 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ChartLegend>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Full: Story = {};
export const Minimal: Story = {
  args: {
    items: [
      { swatch: 'focus', label: 'Frost Wisp' },
      { swatch: 'peer', label: '43 compared' },
    ],
    trailing: undefined,
  },
};
