import type { Meta, StoryObj } from '@storybook/react';
import { Info, MapPinOff } from 'lucide-react';
import { IconHint } from '../../src/components/overlays/IconHint';

const ICONS = { help: undefined, info: Info, mapPinOff: MapPinOff };

const meta = {
  title: 'Overlays/IconHint',
  component: IconHint,
  tags: ['autodocs'],
  args: {
    label: 'The map has no spawn point for this mob, so there is no grind score.',
    icon: MapPinOff,
    align: 'start',
  },
  argTypes: {
    icon: { control: 'select', options: Object.keys(ICONS), mapping: ICONS },
    align: { control: 'inline-radio', options: ['start', 'end'] },
  },
  decorators: [
    (Story) => (
      <div style={{ padding: '24px 24px 120px' }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof IconHint>;
export default meta;
type Story = StoryObj<typeof meta>;

export const SpawnPointUnknown: Story = {};
export const DefaultIcon: Story = {
  args: { icon: undefined, label: 'Kills per minute assumes base speed.' },
};
