import type { Meta, StoryObj } from '@storybook/react';
import { CountBadge } from '../../src/components/core/CountBadge';

const meta = {
  title: 'Core/CountBadge',
  component: CountBadge,
  tags: ['autodocs'],
  args: { count: 3 },
} satisfies Meta<typeof CountBadge>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** Beside a label, taking its colour. */
export const InAButton: Story = {
  render: (args) => (
    <button
      type="button"
      data-surface="tooltip"
      className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-tooltip)] px-3.5 py-2 text-[13px] font-bold text-[color:var(--text-on-tooltip)]"
    >
      All filters <CountBadge {...args} label={`${args.count} active`} />
    </button>
  ),
};

export const Large: Story = { args: { count: 1280 } };
