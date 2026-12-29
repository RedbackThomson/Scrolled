import type { ReactNode } from 'react';

export interface ScoreBreakdownRow {
  label: ReactNode;
  value: ReactNode;
  /** Draws the value in the warning colour, for a factor that drags the score down. */
  warn?: boolean;
}

export interface ScoreBreakdownProps {
  title: ReactNode;
  /** One line under the title, e.g. what the score is relative to. */
  subtitle?: ReactNode;
  rows: ScoreBreakdownRow[];
  footnote?: ReactNode;
}

/** The inputs behind a score as a short label/value list, sized for a hover card. */
export function ScoreBreakdown({ title, subtitle, rows, footnote }: ScoreBreakdownProps) {
  return (
    <div
      style={{ width: 248, maxWidth: 'calc(100vw - 2rem)', font: '500 12.5px var(--font-body)' }}
    >
      <div style={{ font: '700 13.5px var(--font-display)', color: 'var(--text-1)' }}>{title}</div>
      {subtitle && <div style={{ color: 'var(--text-2)', marginTop: 2 }}>{subtitle}</div>}
      <dl
        style={{
          display: 'grid',
          gridTemplateColumns: 'auto 1fr',
          columnGap: 12,
          rowGap: 4,
          margin: '10px 0 0',
        }}
      >
        {rows.map((r, i) => (
          <div key={i} style={{ display: 'contents' }}>
            <dt style={{ color: 'var(--text-2)' }}>{r.label}</dt>
            <dd
              style={{
                margin: 0,
                textAlign: 'right',
                fontWeight: 700,
                fontVariantNumeric: 'tabular-nums',
                color: r.warn ? 'var(--warn)' : 'var(--text-1)',
              }}
            >
              {r.value}
            </dd>
          </div>
        ))}
      </dl>
      {footnote && (
        <div
          style={{
            marginTop: 10,
            paddingTop: 8,
            borderTop: '1px solid var(--tooltip-line)',
            color: 'var(--text-2)',
            fontSize: 11.5,
          }}
        >
          {footnote}
        </div>
      )}
    </div>
  );
}
