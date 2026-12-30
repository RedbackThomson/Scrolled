import { useRef, type ReactNode } from 'react';
import { HoverPopover } from '../overlays/HoverPopover';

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
  /**
   * A card explaining the value. The value becomes a button that opens it on
   * hover, focus or tap, beside the row so the row stays readable.
   */
  details?: ReactNode;
  /** Accessible name for the value button, e.g. "Details for Blood Reindeer". */
  detailsLabel?: string;
}

/** A compact list row: title and subtitle on the left, a ranked figure on the right. */
export function ValueRow({
  leading,
  title,
  subtitle,
  value,
  valueLabel,
  trailing,
  details,
  detailsLabel,
}: ValueRowProps) {
  const rowRef = useRef<HTMLLIElement>(null);
  const figure = value != null && (
    <span className="shrink-0 text-right text-[13px] font-bold tabular-nums">
      {value}
      {valueLabel != null && (
        <small className="block text-[10.5px] font-semibold text-[color:var(--text-2)]">
          {valueLabel}
        </small>
      )}
    </span>
  );
  return (
    <li
      ref={rowRef}
      className="flex items-center gap-2.5 rounded-xl px-1.5 py-[7px] hover:bg-[var(--surface-row-hover)]"
    >
      {leading}
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1.5 text-[13.5px] font-bold">{title}</div>
        {subtitle != null && (
          <div className="truncate text-xs text-[color:var(--text-2)]">{subtitle}</div>
        )}
      </div>
      {details && figure ? (
        <HoverPopover content={details} side="beside" anchorRef={rowRef} openOnClick delay={150}>
          <button
            type="button"
            aria-label={detailsLabel}
            className="sc-focus-ring -my-1 cursor-help rounded-lg px-1 py-1 hover:bg-[var(--surface-row-hover)]"
          >
            {figure}
          </button>
        </HoverPopover>
      ) : (
        figure
      )}
      {trailing}
    </li>
  );
}
