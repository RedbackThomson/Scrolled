import type { ReactNode } from 'react';

export interface ChartTooltipProps {
  /** Image or glyph on the left, e.g. an entity avatar. */
  media?: ReactNode;
  title: ReactNode;
  /** Small marker after the title, e.g. a badge icon. */
  titleAdornment?: ReactNode;
  /** Detail lines under the title. */
  children?: ReactNode;
  /** Full-width row under the body, e.g. a link to open the item. */
  footer?: ReactNode;
}

/** The compact dark card shown for a point on a chart. */
export function ChartTooltip({
  media,
  title,
  titleAdornment,
  children,
  footer,
}: ChartTooltipProps) {
  return (
    <div
      data-surface="tooltip"
      role="tooltip"
      className="shadow-float rounded-xl p-2 pr-3 text-[12px] leading-snug"
      style={{ background: 'var(--surface-tooltip)', color: 'var(--text-on-tooltip)' }}
    >
      <div className="flex items-center gap-2.5">
        {media && <div className="shrink-0">{media}</div>}
        <div className="min-w-0">
          <p className="flex items-center gap-1 truncate text-[13px] font-semibold">
            <span className="truncate">{title}</span>
            {titleAdornment}
          </p>
          {children}
        </div>
      </div>
      {footer && <div className="mt-1.5 truncate pl-0.5">{footer}</div>}
    </div>
  );
}
