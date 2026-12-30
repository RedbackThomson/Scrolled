import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { EditableField } from '../../src/components/data/EditableField';
import { InfoList } from '../../src/components/surfaces/InfoRow';
import { NumberField } from '../../src/components/forms/NumberField';
import { ChoiceList } from '../../src/components/forms/ChoiceList';
import { Switch } from '../../src/components/forms/Switch';

const meta = {
  title: 'Data/EditableField',
  component: EditableField,
  tags: ['autodocs'],
  args: {
    label: 'Level',
    value: '34',
    editing: false,
    onEdit: () => {},
    onSave: () => {},
    onCancel: () => {},
  },
  decorators: [
    (Story) => (
      <div style={{ width: 340 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof EditableField>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Reading: Story = {};
export const Empty: Story = { args: { label: 'Maximum level', empty: true } };
export const WithUnit: Story = { args: { label: 'Sell price', value: '1,200', suffix: 'mesos' } };
export const Changed: Story = {
  args: { label: 'HP', value: '9,000', changed: { was: '8,500', onRevert: () => {} } },
};
export const LongText: Story = {
  args: {
    label: 'Description',
    value: 'A potion made out of red herbs. Recovers 50 HP, and tastes better than it looks.',
  },
};
export const ReadOnly: Story = {
  args: { label: 'Maps it appears on', value: '3', readOnly: true },
};

function NumberEditor() {
  const [value, setValue] = useState<number | null | undefined>(34);
  const [note, setNote] = useState('');
  const [editing, setEditing] = useState(true);
  return (
    <EditableField
      label="Level"
      value={value ?? undefined}
      empty={value == null}
      editing={editing}
      onEdit={() => setEditing(true)}
      onSave={() => setEditing(false)}
      onCancel={() => setEditing(false)}
      error={value === undefined ? 'Enter a number from 0 to 255' : undefined}
      note={{ value: note, onChange: setNote }}
    >
      <NumberField
        size="sm"
        aria-label="Level"
        value={34}
        min={0}
        max={255}
        clearable
        onChange={setValue}
      />
    </EditableField>
  );
}

export const EditingNumber: Story = { render: () => <NumberEditor /> };

function ChoiceEditor() {
  const [value, setValue] = useState<string[]>(['Henesys']);
  return (
    <EditableField
      label="Area"
      value={value[0]}
      editing
      onEdit={() => {}}
      onSave={() => {}}
      onCancel={() => {}}
    >
      <ChoiceList
        label="Area"
        options={['Henesys', 'Ellinia', 'Perion', 'Kerning City'].map((v) => ({
          value: v,
          label: v,
        }))}
        value={value}
        onChange={setValue}
        allowNew
      />
    </EditableField>
  );
}

export const EditingChoice: Story = { render: () => <ChoiceEditor /> };

function Panel() {
  const [boss, setBoss] = useState(true);
  const [editing, setEditing] = useState<string | null>(null);
  const row = (id: string, label: string, value: string) => (
    <EditableField
      label={label}
      value={value}
      editing={editing === id}
      onEdit={() => setEditing(id)}
      onSave={() => setEditing(null)}
      onCancel={() => setEditing(null)}
    >
      {id === 'boss' ? (
        <Switch checked={boss} onChange={setBoss} label={boss ? 'Yes' : 'No'} />
      ) : (
        <NumberField size="sm" aria-label={label} value={Number(value)} onChange={() => {}} />
      )}
    </EditableField>
  );
  return (
    <InfoList>
      {row('level', 'Level', '34')}
      {row('hp', 'HP', '1200')}
      {row('boss', 'Boss', boss ? 'Yes' : 'No')}
    </InfoList>
  );
}

export const InAList: Story = { render: () => <Panel /> };
