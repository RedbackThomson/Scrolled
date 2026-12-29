import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

/** A sunken panel inside a home section, with a small heading. */
export function HomePanel({
  icon: Icon,
  title,
  subtitle,
  children,
}: {
  icon: LucideIcon;
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0 rounded-2xl bg-[var(--surface-sunken)] px-3 pb-2 pt-3 shadow-[var(--shadow-input)]">
      <h3 className="font-display flex items-center gap-2 text-[15px] font-semibold">
        <Icon className="h-4 w-4" />
        {title}
      </h3>
      <p className="text-muted-foreground mb-2 text-xs">{subtitle}</p>
      {children}
    </div>
  );
}
