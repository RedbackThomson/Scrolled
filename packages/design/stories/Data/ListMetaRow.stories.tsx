import type { Meta, StoryObj } from '@storybook/react';
import { ListMetaRow } from '../../src/components/data/ListMetaRow';

const meta = {
  title: 'Data/ListMetaRow',
  component: ListMetaRow,
  tags: ['autodocs'],
  args: { total: 1295, entityPlural: 'mobs', filtered: false, onClear: () => {}, onSave: () => {} },
} satisfies Meta<typeof ListMetaRow>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Unfiltered: Story = { args: { onSave: undefined } };
export const Filtered: Story = { args: { total: 309, unfilteredTotal: 1295, filtered: true } };
export const ChangedFromSaved: Story = {
  args: {
    total: 280,
    unfilteredTotal: 1295,
    filtered: true,
    changed: { name: 'Mid-level mobs', onUpdate: () => {}, onRevert: () => {}, updating: false },
  },
};
export const Compact: Story = {
  args: { total: 309, unfilteredTotal: 1295, filtered: true, compact: true },
};
