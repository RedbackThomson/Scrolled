import type { LucideIcon } from 'lucide-react';
import { Plus } from 'lucide-react';
import { Icon } from '../core/Icon';
import { cn } from '../../lib/cn';

export interface AddTileProps {
  label: string;
  icon?: LucideIcon;
  onClick?: () => void;
  /** Shows the label without acting on clicks, e.g. when a limit is reached */
  inert?: boolean;
  className?: string;
}

/** A dashed tile at the end of a grid of cards that adds another one. */
export function AddTile({ label, icon = Plus, onClick, inert, className }: AddTileProps) {
  return (
    <button
      type="button"
      onClick={inert ? undefined : onClick}
      aria-disabled={inert || undefined}
      className={cn(
        'sc-focus-ring flex min-h-[180px] flex-col items-center justify-center gap-2 rounded-[18px] border-2 border-dashed border-[var(--border-1)] bg-transparent p-4 text-center font-bold text-[color:var(--text-2)]',
        inert ? 'cursor-default' : 'hover:text-[color:var(--text-1)]',
        className,
      )}
    >
      <Icon icon={icon} size={24} />
      {label}
    </button>
  );
}
