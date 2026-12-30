import type { Meta, StoryObj } from '@storybook/react';
import { NumberField } from '../../src/components/forms/NumberField';

const meta = {
  title: 'Forms/NumberField',
  component: NumberField,
  tags: ['autodocs'],
  args: { 'aria-label': 'Level', value: 34, min: 0, max: 255, onChange: () => {} },
} satisfies Meta<typeof NumberField>;
export default meta;
type Story = StoryObj<typeof meta>;

export const WholeNumber: Story = {};
export const Clearable: Story = { args: { clearable: true, value: null } };
export const Decimal: Story = { args: { decimal: true, value: 1.5, min: 0, max: 10 } };
export const WithUnit: Story = { args: { unit: 'mesos', value: 1200, max: 2147483647 } };
export const OutOfRange: Story = { args: { value: 300 } };
