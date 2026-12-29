import { Check } from 'lucide-react';
import { Icon } from '../core/Icon';

export interface TickButtonProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  /** Names what is being ticked, e.g. "Mark Fool's Gold done" */
  label: string;
  /** Diameter in px */
  size?: number;
  disabled?: boolean;
}

/** A round check toggle for marking a row finished. The check shows on hover before it's ticked. */
export function TickButton({ checked, onChange, label, size = 28, disabled }: TickButtonProps) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        e.preventDefault();
        onChange(!checked);
      }}
      className="sc-focus-ring group/tick relative z-[1]"
      style={{
        flex: 'none',
        width: size,
        height: size,
        padding: 0,
        borderRadius: 999,
        display: 'grid',
        placeItems: 'center',
        border: `2px solid ${checked ? 'var(--ok)' : 'var(--border-1)'}`,
        background: checked ? 'var(--ok)' : 'var(--surface-card)',
        color: checked ? '#fff' : 'transparent',
        cursor: disabled ? 'default' : 'pointer',
        transition: 'background var(--dur-base) var(--ease-spring)',
      }}
    >
      <span className={checked ? undefined : 'group-hover/tick:text-[color:var(--ok)]'}>
        <Icon icon={Check} size={Math.round(size * 0.54)} />
      </span>
    </button>
  );
}
