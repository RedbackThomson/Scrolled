import type { Meta, StoryObj } from '@storybook/react';
import { ProgressBar } from '../../src/components/feedback/ProgressBar';

const meta = {
  title: 'Feedback/ProgressBar',
  component: ProgressBar,
  tags: ['autodocs'],
  args: { value: 6, max: 21, label: '6 of 21 done' },
  decorators: [
    (Story) => (
      <div style={{ width: 280 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ProgressBar>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Partway: Story = {};
export const Empty: Story = { args: { value: 0, label: '0 of 21 done' } };
export const Complete: Story = { args: { value: 21, label: '21 of 21 done' } };
export const Bare: Story = { args: { label: undefined, ariaLabel: 'Chain progress' } };
