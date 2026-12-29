import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { TickButton } from '../../src/components/forms/TickButton';

const meta = {
  title: 'Forms/TickButton',
  component: TickButton,
  tags: ['autodocs'],
  args: { checked: false, label: 'Mark Fool’s Gold done', onChange: () => {} },
} satisfies Meta<typeof TickButton>;
export default meta;
type Story = StoryObj<typeof meta>;

function Controlled(props: Parameters<typeof TickButton>[0]) {
  const [checked, setChecked] = useState(props.checked);
  return <TickButton {...props} checked={checked} onChange={setChecked} />;
}

export const Unticked: Story = { render: (args) => <Controlled {...args} /> };
export const Ticked: Story = { render: (args) => <Controlled {...args} checked /> };
export const Small: Story = { render: (args) => <Controlled {...args} size={24} /> };
