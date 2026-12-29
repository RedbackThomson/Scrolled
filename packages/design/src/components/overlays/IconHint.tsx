import { CircleHelp, type LucideIcon } from 'lucide-react';
import { Icon } from '../core/Icon';
import { HoverPopover } from './HoverPopover';

export interface IconHintProps {
  /** The explanation, shown on hover or focus and used as the accessible name. */
  label: string;
  icon?: LucideIcon;
  size?: number;
  /** Popover alignment; use `end` near the right edge of the viewport. */
  align?: 'start' | 'end';
}

/** A small muted icon that explains itself in a hover card, for row-level caveats. */
export function IconHint({ label, icon = CircleHelp, size = 15, align = 'end' }: IconHintProps) {
  return (
    <HoverPopover
      content={<div style={{ maxWidth: 240, font: '500 12.5px var(--font-body)' }}>{label}</div>}
      align={align}
      delay={150}
    >
      <button
        type="button"
        aria-label={label}
        className="sc-focus-ring"
        style={{
          border: 'none',
          background: 'transparent',
          padding: 2,
          borderRadius: 999,
          cursor: 'help',
          display: 'inline-flex',
          color: 'var(--text-2)',
        }}
      >
        <Icon icon={icon} size={size} />
      </button>
    </HoverPopover>
  );
}
