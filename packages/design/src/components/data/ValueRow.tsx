import type { ReactNode } from 'react';

export interface ValueRowProps {
  /** A tile or avatar at the start */
  leading?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  /** The figure the list is ranked by, right-aligned */
  value?: ReactNode;
  /** A small caption under the value, e.g. "EXP" */
  valueLabel?: ReactNode;
  /** A control after the value, e.g. a tick */
  trailing?: ReactNode;
}

/** A compact list row: title and subtitle on the left, a ranked figure on the right. */
export function ValueRow({ leading, title, subtitle, value, valueLabel, trailing }: ValueRowProps) {
  return (
    <li className="flex items-center gap-2.5 rounded-xl px-1.5 py-[7px] hover:bg-[var(--surface-row-hover)]">
      {leading}
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1.5 text-[13.5px] font-bold">{title}</div>
        {subtitle != null && (
          <div className="truncate text-xs text-[color:var(--text-2)]">{subtitle}</div>
        )}
      </div>
      {value != null && (
        <span className="shrink-0 text-right text-[13px] font-bold tabular-nums">
          {value}
          {valueLabel != null && (
            <small className="block text-[10.5px] font-semibold text-[color:var(--text-2)]">
              {valueLabel}
            </small>
          )}
        </span>
      )}
      {trailing}
    </li>
  );
}
