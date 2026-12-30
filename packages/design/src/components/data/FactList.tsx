import type { CSSProperties, ReactNode } from 'react';

export interface FactListRow {
  label: ReactNode;
  value: ReactNode;
  /** Draws the value in the warning colour. */
  warn?: boolean;
}

/** Short label and value pairs, labels on the left and values right-aligned, sized for cards and tooltips. */
export function FactList({ rows, style }: { rows: FactListRow[]; style?: CSSProperties }) {
  return (
    <dl
      style={{
        display: 'grid',
        gridTemplateColumns: 'auto 1fr',
        columnGap: 12,
        rowGap: 4,
        margin: 0,
        ...style,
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
  );
}
