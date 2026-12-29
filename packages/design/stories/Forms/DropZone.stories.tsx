import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { Database, FileCheck2 } from 'lucide-react';
import { DropZone } from '../../src/components/forms/DropZone';

const meta = {
  title: 'Forms/DropZone',
  component: DropZone,
  tags: ['autodocs'],
  args: {
    extensions: ['.scrolled-dataset'],
    kind: 'a .scrolled-dataset file',
    title: 'Open a dataset to review',
    hint: 'Drop a .scrolled-dataset file here, or choose one.',
    icon: Database,
    buttonLabel: 'Open a dataset',
    onFiles: () => {},
  },
  argTypes: {
    status: { control: 'inline-radio', options: ['idle', 'busy'] },
    size: { control: 'inline-radio', options: ['md', 'sm'] },
    icon: { control: false },
    buttonIcon: { control: false },
  },
} satisfies Meta<typeof DropZone>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Idle: Story = {};
export const Busy: Story = { args: { status: 'busy', busyLabel: 'Opening the dataset' } };
export const Failed: Story = {
  args: { error: 'This dataset was made for an older version of Scrolled.' },
};
export const Small: Story = {
  args: {
    size: 'sm',
    extensions: ['.scrolled-rules', '.json'],
    kind: 'a .scrolled-rules file',
    title: 'Open a rules file',
    hint: 'or drop one here',
    icon: FileCheck2,
    buttonLabel: 'Open a rules file…',
  },
};

function AreaDemo() {
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <div style={{ height: 420, border: '1px dashed var(--border-1)' }}>
      <DropZone
        area
        extensions={['.scrolled-dataset']}
        kind="a .scrolled-dataset file"
        title="Drop anywhere in this box"
        hint={
          picked
            ? `Picked ${picked}`
            : 'Try a wrong file, a folder or two files to see the messages.'
        }
        icon={Database}
        buttonLabel="Open a dataset"
        onFiles={(files) => setPicked(files[0]!.name)}
      />
    </div>
  );
}
export const WholeArea: Story = { render: () => <AreaDemo /> };
