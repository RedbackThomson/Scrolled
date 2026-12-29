import type { ReactNode } from 'react';
import { Switch } from '../forms/Switch';
import { cn } from '../../lib/cn';

export interface ToggleListItemProps {
  title: ReactNode;
  subtitle?: ReactNode;
  /** After the title, e.g. a "3 new" chip */
  badge?: ReactNode;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  /** Accessible name for the switch */
  switchLabel: string;
  /** The row whose details are open */
  active?: boolean;
  onSelect: () => void;
}

/** A selectable list row with its own on/off switch, e.g. a rule or a filter preset. */
export function ToggleListItem({
  title,
  subtitle,
  badge,
  checked,
  onCheckedChange,
  switchLabel,
  active,
  onSelect,
}: ToggleListItemProps) {
  return (
    <div
      className={cn(
        'flex items-center gap-2.5 rounded-[14px] px-2.5 py-2 transition-colors',
        active ? 'bg-[var(--surface-selected)]' : 'hover:bg-[var(--surface-row-hover)]',
      )}
    >
      <Switch checked={checked} onChange={onCheckedChange} ariaLabel={switchLabel} />
      <button
        type="button"
        onClick={onSelect}
        aria-current={active || undefined}
        className="sc-focus-ring flex min-w-0 flex-1 flex-col items-start rounded-md text-left"
      >
        <span className="flex w-full min-w-0 items-center gap-1.5">
          <span className="truncate text-[13px] font-semibold text-[var(--text-1)]">{title}</span>
          {badge}
        </span>
        {subtitle && <span className="truncate text-xs text-[var(--text-2)]">{subtitle}</span>}
      </button>
    </div>
  );
}
