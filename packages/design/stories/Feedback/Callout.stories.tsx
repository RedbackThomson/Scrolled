import type { Meta, StoryObj } from '@storybook/react';
import { Eye, EyeOff, Info, Lightbulb, TriangleAlert } from 'lucide-react';
import { Button } from '../../src/components/core/Button';
import { Callout } from '../../src/components/feedback/Callout';

const meta = {
  title: 'Feedback/Callout',
  component: Callout,
  tags: ['autodocs'],
  args: { tone: 'info', icon: Info, children: 'Keep rules beat Hide rules.' },
  argTypes: {
    tone: { control: 'inline-radio', options: ['info', 'ok', 'warn', 'danger'] },
    icon: { control: false },
  },
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 380 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Callout>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Info_: Story = { name: 'Info' };
export const Ok: Story = {
  args: { tone: 'ok', icon: Eye, children: 'Visible. Nothing hides it.' },
};
export const Danger: Story = {
  args: { tone: 'danger', icon: EyeOff, children: 'Hidden by the rule “Unnamed maps”.' },
};
export const Warn: Story = {
  args: {
    tone: 'warn',
    icon: TriangleAlert,
    children: (
      <>
        <b>This rule relies on something missing.</b> Missing data doesn’t prove something is gone.
      </>
    ),
  },
};
export const WithAction: Story = {
  args: {
    icon: Lightbulb,
    children: (
      <div className="flex flex-col items-start gap-1.5">
        <span>
          A quest asks you to kill <b>Jr. Wraith</b>.
        </span>
        <Button size="sm" variant="secondary">
          Add as a source
        </Button>
      </div>
    ),
  },
};
