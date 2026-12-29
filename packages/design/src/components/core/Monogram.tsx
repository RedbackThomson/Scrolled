import type { CSSProperties, ReactNode } from 'react';

export interface MonogramProps {
  /** The first letter becomes the mark */
  name: string;
  /** Fill hue (0–360) */
  hue: number;
  /** Diameter in px; 40 and up switch to a rounded square */
  size?: number;
  /** Small tag pinned to the bottom-right corner, e.g. a level */
  badge?: ReactNode;
  className?: string;
  style?: CSSProperties;
}

/** A coloured initial standing in for a person or character that has no picture. */
export function Monogram({ name, hue, size = 34, badge, className, style }: MonogramProps) {
  const letter = Array.from(name.trim())[0]?.toUpperCase() ?? '?';
  const square = size >= 40;
  return (
    <span
      aria-hidden
      className={className}
      style={{
        position: 'relative',
        flex: 'none',
        display: 'grid',
        placeItems: 'center',
        width: size,
        height: size,
        borderRadius: square ? Math.round(size * 0.31) : 999,
        font: `600 ${Math.round(size * 0.44)}px/1 var(--font-display)`,
        color: '#fff',
        background: `linear-gradient(160deg, oklch(0.74 0.13 ${hue}), oklch(0.58 0.15 ${hue}))`,
        boxShadow: `inset 0 -2px 0 oklch(0.45 0.12 ${hue} / .6), inset 0 1px 0 rgba(255,255,255,.35)`,
        ...style,
      }}
    >
      {letter}
      {badge != null && (
        <span
          style={{
            position: 'absolute',
            right: -6,
            bottom: -4,
            padding: '2px 4px',
            borderRadius: 999,
            background: 'var(--surface-card)',
            color: 'var(--text-1)',
            border: '1.5px solid var(--border-1)',
            font: '700 10px/1 var(--font-body)',
          }}
        >
          {badge}
        </span>
      )}
    </span>
  );
}
