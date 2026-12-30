/** A small round count beside a label, e.g. how many filters are active. Takes the label's colour. */
export function CountBadge({ count, label }: { count: number; label?: string }) {
  return (
    <span
      aria-label={label}
      className="inline-grid h-[18px] min-w-[18px] place-items-center rounded-full px-1 text-[11px] font-bold tabular-nums leading-none"
      style={{ background: 'color-mix(in oklab, currentColor 18%, transparent)' }}
    >
      {count.toLocaleString()}
    </span>
  );
}
