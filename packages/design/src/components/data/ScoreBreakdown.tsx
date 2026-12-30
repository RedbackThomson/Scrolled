import type { ReactNode } from 'react';

export interface ScoreBreakdownRow {
  label: ReactNode;
  value: ReactNode;
  /** Draws the value in the warning colour, for a factor that drags the score down. */
  warn?: boolean;
}

/** A labelled group of rows, for a card that describes more than one thing. */
export interface ScoreBreakdownSection {
  /** What the group is about, e.g. "Mob" or "Map". */
  heading: ReactNode;
  /** A full sentence before the rows. */
  lead?: ReactNode;
  rows: ScoreBreakdownRow[];
}

export interface ScoreBreakdownProps {
  title: ReactNode;
  /** One line under the title, e.g. what the score is relative to. */
  subtitle?: ReactNode;
  rows?: ScoreBreakdownRow[];
  /** Groups shown after `rows`, each under its own heading. */
  sections?: ScoreBreakdownSection[];
  footnote?: ReactNode;
}

function Rows({ rows, gap }: { rows: ScoreBreakdownRow[]; gap: number }) {
  return (
    <dl
      style={{
        display: 'grid',
        gridTemplateColumns: 'auto 1fr',
        columnGap: 12,
        rowGap: 4,
        margin: `${gap}px 0 0`,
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

/** The inputs behind a score as a short label/value list, sized for a hover card. */
export function ScoreBreakdown({
  title,
  subtitle,
  rows = [],
  sections = [],
  footnote,
}: ScoreBreakdownProps) {
  return (
    <div
      style={{ width: 248, maxWidth: 'calc(100vw - 2rem)', font: '500 12.5px var(--font-body)' }}
    >
      <div style={{ font: '700 13.5px var(--font-display)', color: 'var(--text-1)' }}>{title}</div>
      {subtitle && <div style={{ color: 'var(--text-2)', marginTop: 2 }}>{subtitle}</div>}
      {rows.length > 0 && <Rows rows={rows} gap={10} />}
      {sections.map((sec, i) => (
        <section
          key={i}
          style={{ marginTop: 10, paddingTop: 8, borderTop: '1px solid var(--tooltip-line)' }}
        >
          <div
            style={{
              color: 'var(--text-2)',
              font: '700 10.5px var(--font-body)',
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
            }}
          >
            {sec.heading}
          </div>
          {sec.lead && <p style={{ margin: '4px 0 0', color: 'var(--text-1)' }}>{sec.lead}</p>}
          {sec.rows.length > 0 && <Rows rows={sec.rows} gap={6} />}
        </section>
      ))}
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
