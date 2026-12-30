import type { ReactNode, RefObject } from 'react';
import { Trophy } from 'lucide-react';
import { Icon } from '../core/Icon';
import { HoverPopover } from '../overlays/HoverPopover';

export interface ScoreGaugeProps {
  /** 0–100. */
  value: number;
  /** `sm` fits a list row; `lg` suits a header or summary card. */
  size?: 'sm' | 'md' | 'lg';
  /** Marks the top entry with a small muted trophy; the ring itself looks like any other. */
  best?: boolean;
  /** Accessible name, e.g. "Grind score 72%". */
  label: string;
  /** Shown on hover, focus or tap, typically a `ScoreBreakdown`. */
  details?: ReactNode;
  /** Popover alignment; use `end` near the right edge of the viewport. */
  align?: 'start' | 'end';
  /** Open the details beside this element, such as the gauge's list row, so they don't cover the rows below. */
  anchorRef?: RefObject<HTMLElement | null>;
}

const SIZES = {
  sm: { box: 30, stroke: 3, font: 10, suffix: false, marker: 10 },
  md: { box: 40, stroke: 3.5, font: 12, suffix: true, marker: 12 },
  lg: { box: 64, stroke: 5, font: 17, suffix: true, marker: 14 },
} as const;

// Quiet colours: the ring carries the value, the number stays in body text.
const TIERS: { min: number; ring: string }[] = [
  { min: 60, ring: 'var(--ok)' },
  { min: 25, ring: 'var(--accent)' },
  { min: 0, ring: 'var(--text-2)' },
];

/** A ring that fills to a 0–100 score, with the number in the middle. */
export function ScoreGauge({
  value,
  size = 'sm',
  best,
  label,
  details,
  align = 'end',
  anchorRef,
}: ScoreGaugeProps) {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  const s = SIZES[size];
  const r = (s.box - s.stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const ring = TIERS.find((t) => pct >= t.min)!.ring;

  const gauge = (
    <span
      role={details ? undefined : 'img'}
      aria-label={details ? undefined : label}
      style={{
        position: 'relative',
        display: 'inline-grid',
        placeItems: 'center',
        width: s.box,
        height: s.box,
        flexShrink: 0,
      }}
    >
      <svg width={s.box} height={s.box} aria-hidden style={{ position: 'absolute', inset: 0 }}>
        <circle
          cx={s.box / 2}
          cy={s.box / 2}
          r={r}
          fill="none"
          stroke="color-mix(in oklab, var(--text-2) 22%, transparent)"
          strokeWidth={s.stroke}
        />
        {pct > 0 && (
          <circle
            cx={s.box / 2}
            cy={s.box / 2}
            r={r}
            fill="none"
            stroke={ring}
            strokeWidth={s.stroke}
            strokeLinecap={pct < 100 ? 'round' : 'butt'}
            strokeDasharray={`${(circumference * pct) / 100} ${circumference}`}
            transform={`rotate(-90 ${s.box / 2} ${s.box / 2})`}
          />
        )}
      </svg>
      <span
        aria-hidden
        style={{
          position: 'relative',
          font: `700 ${s.font}px var(--font-body)`,
          fontVariantNumeric: 'tabular-nums',
          letterSpacing: '-0.02em',
          color: 'var(--text-1)',
          lineHeight: 1,
        }}
      >
        {pct}
        {s.suffix && <span style={{ fontSize: '0.7em', color: 'var(--text-2)' }}>%</span>}
      </span>
      {best && (
        <span
          aria-hidden
          style={{
            position: 'absolute',
            right: -3,
            bottom: -3,
            display: 'inline-grid',
            placeItems: 'center',
            width: s.marker + 4,
            height: s.marker + 4,
            borderRadius: 999,
            background: 'var(--surface-card)',
            color: 'var(--text-2)',
          }}
        >
          <Icon icon={Trophy} size={s.marker - 2} />
        </span>
      )}
    </span>
  );
  if (!details) return gauge;
  return (
    <HoverPopover
      content={details}
      align={align}
      delay={150}
      {...(anchorRef && { side: 'beside' as const, anchorRef, openOnClick: true })}
    >
      <button
        type="button"
        aria-label={label}
        className="sc-focus-ring"
        style={{
          border: 'none',
          background: 'transparent',
          padding: 0,
          borderRadius: 999,
          cursor: 'help',
          display: 'inline-flex',
        }}
      >
        {gauge}
      </button>
    </HoverPopover>
  );
}
