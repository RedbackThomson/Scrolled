import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { NumberStepper } from '../../src/components/forms/NumberStepper';
import { Select } from '../../src/components/forms/Select';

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
export const AtMaximum: Story = { render: (args) => <Controlled {...args} value={200} /> };

/** One, two and three digits take the same width, so the box never changes size. */
export const DigitWidths: Story = {
  render: (args) => (
    <span style={{ display: 'inline-flex', flexDirection: 'column', gap: 8 }}>
      <Controlled {...args} value={7} />
      <Controlled {...args} value={34} />
      <Controlled {...args} value={165} />
    </span>
  ),
};

/** Beside a small button: the box matches its height. */
export const BesideAButton: Story = {
  render: (args) => (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
      <Controlled {...args} />
      <button
        type="button"
        className="h-8 rounded-[10px] bg-[var(--surface-card)] px-[11px] text-[12.5px] font-bold [box-shadow:var(--shadow-btn-secondary)]"
      >
        Edit
      </button>
    </span>
  ),
};

/** Beside a form field: `size="md"` matches the field's height. */
export const BesideAField: Story = {
  render: (args) => (
    <span style={{ display: 'inline-flex', alignItems: 'flex-end', gap: 16 }}>
      <Select label="Class" defaultValue="beginner" style={{ width: 200 }}>
        <option value="beginner">Beginner</option>
      </Select>
      <Controlled {...args} label={undefined} size="md" />
    </span>
  ),
};
