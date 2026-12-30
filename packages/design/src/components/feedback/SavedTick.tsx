import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { Icon } from '../core/Icon';

export interface SavedTickProps {
  /** When the value was last saved; each new time shows the tick again. Null hides it. */
  savedAt: number | null;
  /** Announced to screen readers when the tick shows, e.g. "Level saved". */
  label?: string;
  /** How long the tick stays before fading, in ms. */
  holdMs?: number;
}

/**
 * A small tick that pops in beside a control once its value is saved, then
 * fades. It always takes the same room, so nothing around it moves. With
 * reduced motion it appears and disappears without animating.
 */
export function SavedTick({ savedAt, label = 'Saved', holdMs = 1400 }: SavedTickProps) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (savedAt === null) {
      setShown(false);
      return;
    }
    setShown(true);
    const t = window.setTimeout(() => setShown(false), holdMs);
    return () => window.clearTimeout(t);
  }, [savedAt, holdMs]);

  return (
    <span className="relative inline-grid h-5 w-5 shrink-0 place-items-center">
      <span role="status" className="sr-only">
        {shown ? label : ''}
      </span>
      {savedAt !== null && (
        <span
          key={savedAt}
          aria-hidden
          className="animate-pop grid h-5 w-5 place-items-center rounded-full bg-[var(--ok-halo)] text-[color:var(--ok)] transition-opacity ease-out [transition-duration:420ms]"
          style={{ opacity: shown ? 1 : 0 }}
        >
          <Icon icon={Check} size={13} />
        </span>
      )}
    </span>
  );
}
