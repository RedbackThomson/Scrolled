import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Icon } from '../core/Icon';
import { cn } from '../../lib/cn';

export interface CalloutProps {
  /** ok = settled/visible, danger = removed/hidden, warn = needs a look, info = a hint */
  tone?: 'info' | 'ok' | 'warn' | 'danger';
  icon?: LucideIcon;
  children: ReactNode;
  className?: string;
}

const TONES = {
  info: 'border-[var(--border-1)] bg-[var(--surface-sunken)]',
  ok: 'border-[color-mix(in_oklab,var(--ok)_45%,transparent)] bg-[color-mix(in_oklab,var(--ok)_10%,transparent)]',
  warn: 'border-[color-mix(in_oklab,var(--warn)_55%,transparent)] bg-[color-mix(in_oklab,var(--warn)_12%,transparent)]',
  danger:
    'border-[color-mix(in_oklab,var(--danger)_45%,transparent)] bg-[color-mix(in_oklab,var(--danger)_9%,transparent)]',
};

const ICON_COLOR = {
  info: 'var(--text-2)',
  ok: 'var(--ok)',
  warn: 'var(--warn)',
  danger: 'var(--danger)',
};

/** An inline note inside a panel or form: a reason, a caution or a hint. Takes rich content. */
export function Callout({ tone = 'info', icon, children, className }: CalloutProps) {
  return (
    <div
      className={cn(
        'flex items-start gap-2.5 rounded-[14px] border-[1.5px] px-3 py-2.5 text-[13px] leading-snug text-[var(--text-1)]',
        TONES[tone],
        className,
      )}
    >
      {icon && (
        <span className="mt-px flex-none" style={{ color: ICON_COLOR[tone] }}>
          <Icon icon={icon} size={15} />
        </span>
      )}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
