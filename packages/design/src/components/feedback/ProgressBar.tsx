export interface ProgressBarProps {
  value: number;
  max: number;
  /** Text after the bar, e.g. "3 of 21 done"; omit for a bare bar */
  label?: string;
  /** Names the bar for screen readers when there's no label */
  ariaLabel?: string;
}

/** A thin filled bar with an optional count beside it. */
export function ProgressBar({ value, max, label, ariaLabel }: ProgressBarProps) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <span style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 96 }}>
      <span
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-label={ariaLabel ?? label}
        style={{
          flex: 1,
          height: 8,
          borderRadius: 8,
          overflow: 'hidden',
          background: 'var(--surface-sunken)',
          boxShadow: 'var(--shadow-input)',
        }}
      >
        <span
          style={{
            display: 'block',
            height: '100%',
            width: `${pct}%`,
            borderRadius: 8,
            background: 'var(--gradient-accent)',
          }}
        />
      </span>
      {label && (
        <span style={{ font: '700 12px var(--font-body)', whiteSpace: 'nowrap' }}>{label}</span>
      )}
    </span>
  );
}
