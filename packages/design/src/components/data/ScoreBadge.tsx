import type { ReactNode } from 'react';
import { Trophy } from 'lucide-react';
import { Icon } from '../core/Icon';
import { HoverPopover } from '../overlays/HoverPopover';

export interface ScoreBadgeProps {
  /** 0–100. */
  value: number;
  /** Appended to the number, e.g. `%` when the score is a share of a best value. */
  suffix?: string;
  /** Marks the top entry; shows a trophy and the gold surface. */
  best?: boolean;
  /** Accessible name, e.g. "Grind score 72 of 100". */
  label: string;
  /** Shown on hover or focus, typically a `ScoreBreakdown`. */
  details?: ReactNode;
  /** Popover alignment; use `end` near the right edge of the viewport. */
  align?: 'start' | 'end';
}

const TIERS: { min: number; background: string; color: string; bar: string }[] = [
  {
    min: 60,
    background: 'var(--ok-halo)',
    color: 'oklch(var(--chip-fg-l) 0.14 148)',
    bar: 'var(--ok)',
  },
  { min: 25, background: 'var(--accent-glow)', color: 'var(--accent-text)', bar: 'var(--accent)' },
  { min: 0, background: 'var(--surface-sunken)', color: 'var(--text-2)', bar: 'var(--text-2)' },
];

/** A compact 0–100 score pill with a meter, optionally explained in a hover card. */
export function ScoreBadge({
  value,
  suffix = '',
  best,
  label,
  details,
  align = 'end',
}: ScoreBadgeProps) {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  const tier = TIERS.find((t) => pct >= t.min)!;
  const pill = (
    <span
      role={details ? undefined : 'img'}
      aria-label={details ? undefined : label}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        padding: '2px 8px',
        borderRadius: 999,
        font: '700 11.5px var(--font-body)',
        fontVariantNumeric: 'tabular-nums',
        whiteSpace: 'nowrap',
        background: best ? 'var(--gradient-gold)' : tier.background,
        color: best ? 'var(--gold-fg)' : tier.color,
        boxShadow: best
          ? 'inset 0 -2px 0 rgba(0,0,0,.15), inset 0 1px 0 rgba(255,255,255,.6)'
          : 'none',
      }}
    >
      {best && <Icon icon={Trophy} size={11} />}
      <span aria-hidden style={{ minWidth: `${2 + suffix.length}ch`, textAlign: 'right' }}>
        {pct}
        {suffix}
      </span>
      <span
        aria-hidden
        style={{
          width: 26,
          height: 4,
          borderRadius: 999,
          overflow: 'hidden',
          background: 'color-mix(in oklab, currentColor 18%, transparent)',
        }}
      >
        <span
          style={{
            display: 'block',
            width: `${pct}%`,
            height: '100%',
            borderRadius: 999,
            background: best ? 'currentColor' : tier.bar,
          }}
        />
      </span>
    </span>
  );
  if (!details) return pill;
  return (
    <HoverPopover content={details} align={align} delay={150}>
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
        {pill}
      </button>
    </HoverPopover>
  );
}
