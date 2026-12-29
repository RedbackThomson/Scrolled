import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { NumberStepper } from '../../src/components/forms/NumberStepper';

const meta = {
  title: 'Forms/NumberStepper',
  component: NumberStepper,
  tags: ['autodocs'],
  args: { value: 34, min: 1, max: 200, label: 'Lvl', ariaLabel: 'Level', onChange: () => {} },
} satisfies Meta<typeof NumberStepper>;
export default meta;
type Story = StoryObj<typeof meta>;

function Controlled(props: Omit<Parameters<typeof NumberStepper>[0], 'onChange'>) {
  const [value, setValue] = useState(props.value);
  return <NumberStepper {...props} value={value} onChange={setValue} />;
}

export const Level: Story = { render: (args) => <Controlled {...args} /> };
export const NoLabel: Story = { render: (args) => <Controlled {...args} label={undefined} /> };
export const AtMinimum: Story = { render: (args) => <Controlled {...args} value={1} /> };
export const Disabled: Story = { args: { disabled: true } };
