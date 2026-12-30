// Reusable hover-card primitive.
//
// Wraps a single child element with mouseenter/leave handlers, shows a
// portaled card after a delay, keeps the card open while the user moves
// their mouse onto it, and closes on mouseleave / Escape / blur. The card
// is rendered via `createPortal` to <body> so any clipping ancestor
// (e.g. `overflow-x: auto` containers like the table wrapper) can't cut
// it off, and it flips above the trigger when there isn't room below.

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../../lib/cn';

interface HoverPopoverProps {
  /** The trigger — typically a Link or anchor. Wrapped in an inline span. */
  children: ReactNode;
  /** Card content. Only mounted while the card is open so consumers can
   *  fire data fetches inside without paying for unopened triggers. */
  content: ReactNode;
  /** Hover delay before showing, in ms. Default 250. */
  delay?: number;
  /** Grace period after mouseleave before hiding, in ms. Default 120. */
  hideDelay?: number;
  /** Additional className for the popover panel. */
  className?: string;
  /** Skip the panel's own surface and padding, for content that draws its own card. */
  bare?: boolean;
  /** Classes applied to the trigger span itself (positioning, styling). */
  triggerClassName?: string;
  /** Inline style for the trigger span (e.g. absolute positioning). */
  triggerStyle?: CSSProperties;
  /** Extra attributes for the trigger span — typically `data-*` or `aria-*`. */
  triggerProps?: Record<string, string | undefined>;
  /** Click handler for the trigger span (e.g. a clickable map marker). */
  onTriggerClick?: () => void;
  /**
   * Horizontal alignment of the popover relative to the trigger. `start`
   * (default) anchors the popover's left edge to the trigger's left; `end`
   * anchors the popover's right edge to the trigger's right, so the card
   * extends leftward — useful for triggers that sit near the right edge of
   * the viewport (e.g. infobox values in a right-side aside).
   */
  align?: 'start' | 'end';
  /**
   * `beside` opens the card to the left of the trigger, top-aligned with it,
   * so a row and the rows under it stay readable. It tries the right when the
   * left is short of room, then falls back to below or above.
   */
  side?: 'below' | 'beside';
  /** Open on click or tap as well as hover and focus, for touch screens. A tap outside closes it. */
  openOnClick?: boolean;
  /** For `beside`: the element to open beside, such as the trigger's whole row. Defaults to the trigger. */
  anchorRef?: RefObject<HTMLElement | null>;
}

const POPOVER_HEIGHT_GUESS = 240;
const POPOVER_WIDTH_GUESS = 280;
const GAP = 8;

// The card grows out of the corner nearest its trigger.
const GROW_FROM = {
  bottom: { start: 'origin-top-left', end: 'origin-top-right' },
  top: { start: 'origin-bottom-left', end: 'origin-bottom-right' },
  left: { start: 'origin-top-right', end: 'origin-top-right' },
  right: { start: 'origin-top-left', end: 'origin-top-left' },
} as const;

export function HoverPopover({
  children,
  content,
  bare,
  delay = 250,
  hideDelay = 120,
  className,
  triggerClassName,
  triggerStyle,
  triggerProps,
  onTriggerClick,
  align = 'start',
  side = 'below',
  openOnClick,
  anchorRef,
}: HoverPopoverProps) {
  const triggerRef = useRef<HTMLSpanElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    placement: 'top' | 'bottom' | 'left' | 'right';
    align: 'start' | 'end';
  } | null>(null);
  const showTimer = useRef<number | null>(null);
  const hideTimer = useRef<number | null>(null);

  const cancelTimers = useCallback(() => {
    if (showTimer.current !== null) {
      window.clearTimeout(showTimer.current);
      showTimer.current = null;
    }
    if (hideTimer.current !== null) {
      window.clearTimeout(hideTimer.current);
      hideTimer.current = null;
    }
  }, []);

  const startShow = useCallback(() => {
    cancelTimers();
    showTimer.current = window.setTimeout(() => setOpen(true), delay);
  }, [cancelTimers, delay]);

  const startHide = useCallback(() => {
    cancelTimers();
    hideTimer.current = window.setTimeout(() => setOpen(false), hideDelay);
  }, [cancelTimers, hideDelay]);

  useEffect(() => cancelTimers, [cancelTimers]);

  const place = useCallback(() => {
    const t = triggerRef.current;
    if (!t) return;
    const r = t.getBoundingClientRect();
    const a = side === 'beside' ? (anchorRef?.current?.getBoundingClientRect() ?? r) : r;
    if (side === 'beside' && a.left - GAP - POPOVER_WIDTH_GUESS >= 0) {
      const maxTop = window.innerHeight - POPOVER_HEIGHT_GUESS - GAP;
      setCoords({
        top: Math.max(GAP, Math.min(a.top, maxTop)),
        left: a.left - GAP,
        placement: 'left',
        align: 'end',
      });
      return;
    }
    if (side === 'beside' && a.right + GAP + POPOVER_WIDTH_GUESS <= window.innerWidth) {
      const maxTop = window.innerHeight - POPOVER_HEIGHT_GUESS - GAP;
      setCoords({
        top: Math.max(GAP, Math.min(a.top, maxTop)),
        left: a.right + GAP,
        placement: 'right',
        align: 'start',
      });
      return;
    }
    if (side === 'beside') {
      // No room on either side (a phone): open under or over the whole anchor, kept on screen.
      const below = a.bottom + 4 + POPOVER_HEIGHT_GUESS <= window.innerHeight;
      const maxLeft = Math.max(GAP, window.innerWidth - POPOVER_WIDTH_GUESS - GAP);
      setCoords({
        top: below || a.top < POPOVER_HEIGHT_GUESS ? a.bottom + 4 : a.top - 4,
        left: Math.min(Math.max(GAP, a.left), maxLeft),
        placement: below || a.top < POPOVER_HEIGHT_GUESS ? 'bottom' : 'top',
        align: 'start',
      });
      return;
    }
    // Flip above if there's no room below but there is above.
    const fitsBelow = r.bottom + 4 + POPOVER_HEIGHT_GUESS <= window.innerHeight;
    const placement: 'top' | 'bottom' =
      fitsBelow || r.top < POPOVER_HEIGHT_GUESS ? 'bottom' : 'top';
    setCoords({
      top: placement === 'bottom' ? r.bottom + 4 : r.top - 4,
      // `align="end"` switches to right-edge anchoring — the popover is
      // then translated by -100% on X so it extends leftward from the
      // trigger's right edge. Stored separately so the translate logic can
      // combine with the existing `top`/`bottom` flip on Y.
      left: align === 'end' ? r.right : r.left,
      placement,
      align,
    });
  }, [align, side, anchorRef]);

  useLayoutEffect(() => {
    if (!open) return;
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, place]);

  // Escape closes the popover; so does a tap outside one that opens on click.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    if (openOnClick) document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open, openOnClick]);

  const handleClick = () => {
    if (openOnClick) {
      cancelTimers();
      setOpen(true);
    }
    onTriggerClick?.();
  };

  return (
    <>
      <span
        ref={triggerRef}
        className={triggerClassName}
        style={triggerStyle}
        onMouseEnter={startShow}
        onMouseLeave={startHide}
        onFocus={startShow}
        onBlur={startHide}
        onClick={handleClick}
        {...triggerProps}
      >
        {children}
      </span>
      {open &&
        coords &&
        createPortal(
          <div
            ref={popoverRef}
            role="tooltip"
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              transform:
                [
                  coords.align === 'end' ? 'translateX(-100%)' : null,
                  coords.placement === 'top' ? 'translateY(-100%)' : null,
                ]
                  .filter(Boolean)
                  .join(' ') || undefined,
            }}
            className="z-50"
            onMouseEnter={cancelTimers}
            onMouseLeave={startHide}
          >
            {/* The entrance animates `transform`, so it runs on this inner box
             *  and leaves the outer box's positioning translate alone. */}
            <div
              data-surface="tooltip"
              className={cn(
                'animate-[sc-tip_460ms_var(--ease-spring)_150ms_both]',
                !bare &&
                  'bg-card text-card-foreground rounded-xl p-3 shadow-[var(--shadow-tooltip)]',
                GROW_FROM[coords.placement][coords.align],
                className,
              )}
            >
              {content}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
