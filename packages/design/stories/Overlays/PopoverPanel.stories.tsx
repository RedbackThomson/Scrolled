import type { Meta, StoryObj } from '@storybook/react';
import { Button } from '../../src/components/core/Button';
import { PopoverItem } from '../../src/components/overlays/Popover';
import { PopoverPanel } from '../../src/components/overlays/PopoverPanel';
import { usePopover } from '../../src/lib/usePopover';

function Demo({ align }: { align?: 'left' | 'right' }) {
  const { open, setOpen, close, coords, triggerRef, popoverRef } = usePopover<
    HTMLButtonElement,
    HTMLDivElement
  >({ gap: 10 });
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: align === 'right' ? 'flex-end' : 'flex-start',
        padding: 24,
      }}
    >
      <Button ref={triggerRef} variant="secondary" onClick={() => setOpen((o) => !o)}>
        Sort by
      </Button>
      {open && (
        <PopoverPanel
          label="Sort by"
          onClose={close}
          panelRef={popoverRef}
          coords={coords}
          widthClassName="w-60"
          align={align}
          className="p-1.5"
        >
          {['Name', 'Level', 'HP', 'EXP'].map((l) => (
            <PopoverItem key={l} onClick={close}>
              {l}
            </PopoverItem>
          ))}
        </PopoverPanel>
      )}
    </div>
  );
}

const meta = {
  title: 'Overlays/PopoverPanel',
  component: PopoverPanel,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'A trigger-anchored popover on desktop and a bottom sheet on phones. Pair it with `usePopover` for position, outside clicks and Escape.',
      },
    },
  },
} satisfies Meta<typeof PopoverPanel>;
export default meta;
type Story = StoryObj<typeof meta>;

export const AnchoredLeft: Story = {
  args: { label: '', onClose: () => {}, panelRef: null, coords: null, children: null },
  render: () => <Demo />,
};
export const AnchoredRight: Story = {
  args: { label: '', onClose: () => {}, panelRef: null, coords: null, children: null },
  render: () => <Demo align="right" />,
};
