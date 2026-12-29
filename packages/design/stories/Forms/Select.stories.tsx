import type { Meta, StoryObj } from '@storybook/react';
import { Select } from '../../src/components/forms/Select';

const CLASSES = (
  <>
    <optgroup label="Thief">
      <option value="400">Thief</option>
      <option value="410">Assassin</option>
      <option value="412">Night Lord</option>
    </optgroup>
    <optgroup label="Magician">
      <option value="200">Magician</option>
      <option value="232">Bishop</option>
    </optgroup>
  </>
);

const meta = {
  title: 'Forms/Select',
  component: Select,
  tags: ['autodocs'],
  args: { label: 'Class', defaultValue: '412', children: CLASSES },
  argTypes: {
    size: { control: 'inline-radio', options: ['sm', 'md', 'lg'] },
    variant: { control: 'select', options: ['default', 'sunken', 'float', 'ghost'] },
  },
  decorators: [
    (Story) => (
      <div style={{ width: 280 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Select>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Small: Story = { args: { size: 'sm', label: undefined } };
export const Large: Story = { args: { size: 'lg' } };
export const Disabled: Story = { args: { disabled: true } };
export const Invalid: Story = { args: { error: 'Pick a class.' } };
export const WithHint: Story = { args: { hint: 'Optional' } };
export const LongOption: Story = {
  args: {
    label: 'Sort',
    defaultValue: 'long',
    children: (
      <>
        <option value="long">Required level, highest first, then by name</option>
        <option value="name">Name</option>
      </>
    ),
  },
};
