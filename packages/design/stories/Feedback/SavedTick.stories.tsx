import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { SavedTick } from '../../src/components/feedback/SavedTick';
import { NumberStepper } from '../../src/components/forms/NumberStepper';

const meta = {
  title: 'Feedback/SavedTick',
  component: SavedTick,
  tags: ['autodocs'],
  args: { savedAt: 1, label: 'Level saved' },
} satisfies Meta<typeof SavedTick>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Shows once, then fades. Change `savedAt` in the controls to replay it. */
export const Default: Story = {};

function SteppedLevel() {
  const [level, setLevel] = useState(34);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
      <SavedTick savedAt={savedAt} label="Level saved" />
      <NumberStepper
        label="Lvl"
        ariaLabel="Level"
        value={level}
        min={1}
        max={200}
        onChange={(v) => {
          setLevel(v);
          setSavedAt(Date.now());
        }}
      />
    </span>
  );
}

/** Beside a stepper: the tick's room is always reserved, so the stepper never moves. */
export const BesideAStepper: Story = { render: () => <SteppedLevel /> };
