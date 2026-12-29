import type { Meta, StoryObj } from '@storybook/react';
import { Monogram } from '../../src/components/core/Monogram';

const meta = {
  title: 'Core/Monogram',
  component: Monogram,
  tags: ['autodocs'],
  args: { name: 'Pebble', hue: 290, size: 34 },
  argTypes: {
    hue: { control: { type: 'range', min: 0, max: 360 } },
    size: { control: { type: 'range', min: 16, max: 72 } },
  },
} satisfies Meta<typeof Monogram>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithBadge: Story = { args: { badge: 110 } };
export const Large: Story = { args: { size: 52 } };
export const Sizes: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
      <Monogram name="Ash" hue={25} size={16} />
      <Monogram name="Briar" hue={150} size={24} />
      <Monogram name="Cobble" hue={235} size={34} badge={34} />
      <Monogram name="Dune" hue={75} size={52} />
      <Monogram name="Ember" hue={330} size={64} />
    </div>
  ),
};
