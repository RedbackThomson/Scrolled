import type { ReactNode } from 'react';
import { ListCard } from '../surfaces/ListCard';

export interface VerdictCardProps {
  /** One- or two-word judgement, e.g. "About average". */
  verdict: ReactNode;
  /** The sentence behind the verdict, e.g. a percentile. */
  summary?: ReactNode;
  /** Chips beside the verdict. */
  badges?: ReactNode;
  /** The evidence: a chart, controls, a legend. */
  children?: ReactNode;
  /** Drop the card surface when it already sits inside a panel. */
  embedded?: boolean;
}

/** A headline judgement over the chart that backs it up. */
export function VerdictCard({ verdict, summary, badges, children, embedded }: VerdictCardProps) {
  const body = (
    <>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 space-y-1">
          <p className="font-display text-xl font-semibold leading-tight md:text-2xl">{verdict}</p>
          {summary && <p className="text-muted-foreground text-[13.5px] leading-snug">{summary}</p>}
        </div>
        {badges && <div className="flex flex-wrap gap-1.5">{badges}</div>}
      </div>
      {children}
    </>
  );
  return embedded ? (
    <div className="space-y-3">{body}</div>
  ) : (
    <ListCard className="space-y-3 p-4 md:p-5">{body}</ListCard>
  );
}
