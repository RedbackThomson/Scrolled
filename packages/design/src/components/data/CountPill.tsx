import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Icon } from '../core/Icon';

export interface CountPillProps {
  icon: LucideIcon;
  /** Tint of the icon disc (0–360) */
  hue?: number;
  label: string;
  count: number;
  title?: string;
  /** Render the pill as a link: wrap `children` in your router's link with `className`. */
  renderLink?: (props: { className: string; title?: string; children: ReactNode }) => ReactNode;
}

const PILL =
  'sc-focus-ring ease-spring inline-flex h-[38px] items-center gap-2 rounded-full bg-[var(--surface-card)] py-0 pl-1.5 pr-3.5 text-[13.5px] font-bold [box-shadow:var(--shadow-float)] transition-transform duration-300 hover:-translate-y-0.5';

/** A rounded label with an icon disc and a count, usually linking to a filtered list. */
export function CountPill({ icon, hue = 185, label, count, title, renderLink }: CountPillProps) {
  const children = (
    <>
      <span
        className="grid h-7 w-7 place-items-center rounded-full"
        style={{ background: `oklch(0.7 0.12 ${hue} / .18)`, color: `oklch(0.56 0.14 ${hue})` }}
      >
        <Icon icon={icon} size={14} />
      </span>
      {label}
      <span className="font-semibold tabular-nums text-[color:var(--text-2)]">
        {count.toLocaleString()}
      </span>
    </>
  );
  if (renderLink) return <>{renderLink({ className: PILL, title, children })}</>;
  return (
    <span className={PILL} title={title}>
      {children}
    </span>
  );
}
