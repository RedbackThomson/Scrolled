import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface ChartLegendItem {
  /** `focus` = the highlighted entity, `peer` = tinted dots, `muted` = faint dots, `hollow` = rings. */
  swatch: 'focus' | 'peer' | 'muted' | 'hollow';
  label: ReactNode;
}

export interface ChartLegendProps {
  items: ChartLegendItem[];
  /** Pushed to the right end, e.g. the axis name. */
  trailing?: ReactNode;
}

const SWATCH: Record<ChartLegendItem['swatch'], string> = {
  focus: 'bg-primary h-2.5 w-2.5',
  peer: 'bg-primary/60 h-2 w-2',
  muted: 'bg-muted-foreground/40 h-2 w-2',
  hollow: 'border-muted-foreground h-2 w-2 border',
};

/** Swatch-and-label key for the dots of a chart. */
export function ChartLegend({ items, trailing }: ChartLegendProps) {
  return (
    <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px]">
      {items.map((it, i) => (
        <span key={i} className="inline-flex items-center gap-1.5">
          <span className={cn('inline-block shrink-0 rounded-full', SWATCH[it.swatch])} />
          {it.label}
        </span>
      ))}
      {trailing && <span className="ml-auto inline-flex items-center gap-1">{trailing}</span>}
    </div>
  );
}
