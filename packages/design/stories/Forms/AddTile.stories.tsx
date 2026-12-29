import type { Meta, StoryObj } from '@storybook/react';
import { UserPlus } from 'lucide-react';
import { AddTile } from '../../src/components/forms/AddTile';

const meta = {
  title: 'Forms/AddTile',
  component: AddTile,
  tags: ['autodocs'],
  args: { label: 'Add character', icon: UserPlus },
  decorators: [
    (Story) => (
      <div style={{ width: 260 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof AddTile>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const AtLimit: Story = {
  args: { inert: true, label: 'You can save up to 100 characters. Delete one to add another.' },
};
