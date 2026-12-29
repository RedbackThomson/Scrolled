import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { CountBadge } from '../core/CountBadge';
import { Icon } from '../core/Icon';

export interface SegmentedOption {
  value: string;
  label?: string;
  /** Shown after the label as a small badge, e.g. how many saved searches there are. */
  count?: number;
  icon?: LucideIcon;
  title?: string;
  /** Small trailing count or marker, such as unsaved changes. */
  badge?: ReactNode;
}

export interface SegmentedProps {
  options: SegmentedOption[];
  value: string;
  onChange?: (v: string) => void;
  size?: 'sm' | 'md';
}

export function Segmented({ options, value, onChange, size = 'md' }: SegmentedProps) {
  const pad = size === 'sm' ? '4px 10px' : '5px 14px';
  return (
    <div
      style={{
        display: 'inline-flex',
        padding: 3,
        borderRadius: 12,
        background: 'var(--surface-sunken)',
        gap: 2,
      }}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            className="sc-focus-ring"
            title={o.title || o.label}
            aria-label={o.label ? undefined : o.title}
            aria-pressed={on}
            onClick={() => onChange?.(o.value)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: o.label ? pad : '6px 9px',
              border: 'none',
              borderRadius: 9,
              cursor: 'pointer',
              font: '700 13px var(--font-body)',
              color: on ? 'var(--text-1)' : 'var(--text-2)',
              background: on ? 'var(--surface-card)' : 'transparent',
              boxShadow: on ? '0 1px 0 var(--border-1), 0 2px 6px var(--shadow-color)' : 'none',
              transition: 'background var(--dur-fast)',
            }}
          >
            {o.icon && <Icon icon={o.icon} size={15} />}
            {o.label}
            {o.count !== undefined && <CountBadge count={o.count} />}
            {o.badge != null && o.badge !== false && (
              <span
                style={{
                  minWidth: 18,
                  padding: '1px 6px',
                  borderRadius: 999,
                  font: '700 11px var(--font-body)',
                  textAlign: 'center',
                  background: 'var(--gradient-gold)',
                  color: 'var(--gold-fg)',
                }}
              >
                {o.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
