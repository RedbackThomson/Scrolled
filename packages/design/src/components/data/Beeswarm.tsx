import { useEffect, useState, type PointerEvent, type ReactNode } from 'react';
import { useElementWidth } from '../../lib/useElementWidth';
import { PAD_L, PAD_R, makeAxis, nearestDot, packBeeswarm } from './beeswarmLayout';

export interface BeeswarmDot {
  id: number;
  value: number;
  /** Hollow dots are drawn as rings and don't stretch the axis; off-scale ones sit at an edge. */
  hollow?: boolean;
}

export interface BeeswarmRow {
  key: string | number;
  label: string;
  /** Tints the row's dots with the accent and bolds its label. */
  highlight?: boolean;
  dots: BeeswarmDot[];
}

export interface BeeswarmTooltipContext {
  /** Opened by a tap rather than a hover, so the tooltip may hold a link. */
  pinned: boolean;
  /** Whether the dot sits in a highlighted row. */
  highlighted: boolean;
  close: () => void;
}

export interface BeeswarmProps {
  rows: BeeswarmRow[];
  /** Log scale suits values that span orders of magnitude. */
  log?: boolean;
  formatTick: (value: number) => string;
  /** Tick candidates within each decade on a log axis. */
  tickSteps?: number[];
  /** A dot drawn larger with a surface ring, e.g. the entity the chart is about. */
  focusId?: number;
  /** Tooltip body for a dot; the chart positions it. */
  renderTooltip?: (dot: BeeswarmDot, ctx: BeeswarmTooltipContext) => ReactNode;
  /** Mouse click on a dot. Taps open the tooltip instead. */
  onDotClick?: (dot: BeeswarmDot) => void;
  'aria-label': string;
}

/** Below this width the chart uses smaller dots and a shorter stack height. */
export const BEESWARM_COMPACT_WIDTH = 480;
const TOOLTIP_WIDTH = 224;

interface PlacedDot {
  dot: BeeswarmDot;
  x: number;
  y: number;
  r: number;
  highlighted: boolean;
}

/**
 * Rows of dots along one value axis, packed so none overlap. Drawn at the
 * container's real pixel width so labels keep their type size on narrow screens.
 */
export function Beeswarm({
  rows,
  log = false,
  formatTick,
  tickSteps,
  focusId,
  renderTooltip,
  onDotClick,
  'aria-label': ariaLabel,
}: BeeswarmProps) {
  const [ref, measured, container] = useElementWidth<HTMLDivElement>();
  const [active, setActive] = useState<{ id: number; pinned: boolean } | null>(null);
  const pinned = active?.pinned ?? false;
  useEffect(() => {
    if (!pinned) return;
    const close = (e: globalThis.PointerEvent) => {
      if (!container?.contains(e.target as Node)) setActive(null);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [pinned, container]);

  const W = measured || 640;
  const compact = W < BEESWARM_COMPACT_WIDTH;
  const r = compact ? 3.6 : 4.4;
  const focusR = r + 4;
  const maxHalf = compact ? 26 : 32;
  const visible = rows.filter((row) => row.dots.length);
  const domain = visible.flatMap((row) => row.dots.filter((d) => !d.hollow).map((d) => d.value));
  const { x: xOf, ticks } = makeAxis(
    domain.length ? domain : visible.flatMap((row) => row.dots.map((d) => d.value)),
    W,
    { log, tickSteps },
  );

  let top = 6;
  const laidOut = visible.map((row) => {
    const hasFocus = row.dots.some((d) => d.id === focusId);
    const pts = packBeeswarm(
      row.dots,
      xOf,
      r,
      maxHalf,
      hasFocus && focusId !== undefined ? { id: focusId, r: focusR } : undefined,
    );
    const extent = Math.max(focusR, ...pts.map((p) => Math.abs(p.y) + p.r));
    const cy = top + extent + 4;
    top = cy + extent + 4;
    return { row, pts, cy, extent };
  });
  const plotBottom = top;
  const height = plotBottom + 20;
  const dots: PlacedDot[] = laidOut.flatMap(({ row, pts, cy }) =>
    pts.map((p) => ({
      dot: p.item,
      x: p.x,
      y: cy + p.y,
      r: p.r,
      highlighted: !!row.highlight,
    })),
  );
  // Packed dots are smaller than a fingertip, so hits go to the nearest dot within reach.
  const hitAt = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - box.left) * W) / box.width;
    const py = ((e.clientY - box.top) * height) / box.height;
    return nearestDot(dots, px, py, e.pointerType === 'mouse' ? 10 : 18);
  };
  const shown = active ? dots.find((d) => d.dot.id === active.id) : undefined;
  const close = () => setActive(null);
  const tooltip =
    shown && renderTooltip?.(shown.dot, { pinned, highlighted: shown.highlighted, close });
  const below = shown ? shown.y < 92 : false;

  return (
    <div ref={ref} className="relative">
      <svg
        viewBox={`0 0 ${W} ${height}`}
        width={W}
        height={height}
        className="block max-w-full touch-manipulation"
        style={{ cursor: active && !active.pinned && onDotClick ? 'pointer' : undefined }}
        onPointerMove={(e) => {
          if (e.pointerType !== 'mouse') return;
          const hit = hitAt(e);
          setActive((cur) => (cur?.pinned ? cur : hit ? { id: hit.dot.id, pinned: false } : null));
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse') setActive((cur) => (cur?.pinned ? cur : null));
        }}
        onPointerUp={(e) => {
          const hit = hitAt(e);
          if (!hit) return close();
          if (e.pointerType === 'mouse') onDotClick?.(hit.dot);
          else setActive({ id: hit.dot.id, pinned: true });
        }}
        role="img"
        aria-label={ariaLabel}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={xOf(t)}
              x2={xOf(t)}
              y1={0}
              y2={plotBottom}
              stroke="var(--border-1)"
              strokeDasharray="2 3"
            />
            <text
              x={xOf(t)}
              y={plotBottom + 14}
              textAnchor="middle"
              fontSize={11}
              fill="var(--text-2)"
            >
              {formatTick(t)}
            </text>
          </g>
        ))}
        {laidOut.map(({ row, pts, cy, extent }, i) => (
          <g key={row.key}>
            {i > 0 && (
              <line
                x1={PAD_L - 6}
                x2={W - PAD_R}
                y1={cy - extent - 4}
                y2={cy - extent - 4}
                stroke="var(--border-1)"
              />
            )}
            <text
              x={PAD_L - 12}
              y={cy + 4}
              textAnchor="end"
              fontSize={11.5}
              fontWeight={row.highlight ? 650 : 400}
              fill={row.highlight ? 'var(--text-1)' : 'var(--text-2)'}
            >
              {row.label}
            </text>
            {pts.map(({ item, x, y, r: pr }) => {
              if (item.id === focusId) return null;
              const color = row.highlight ? 'var(--accent)' : 'var(--text-2)';
              return item.hollow ? (
                <circle
                  key={item.id}
                  cx={x}
                  cy={cy + y}
                  r={pr - 0.6}
                  fill="none"
                  stroke={color}
                  strokeWidth={1.3}
                  strokeOpacity={0.85}
                />
              ) : (
                <circle
                  key={item.id}
                  cx={x}
                  cy={cy + y}
                  r={pr}
                  fill={color}
                  fillOpacity={row.highlight ? 0.5 : 0.28}
                />
              );
            })}
            {pts
              .filter((p) => p.item.id === focusId)
              .map(({ item, x, y, r: pr }) => (
                <circle
                  key={item.id}
                  cx={x}
                  cy={cy + y}
                  r={pr}
                  fill={item.hollow ? 'var(--surface-card)' : 'var(--accent)'}
                  stroke={item.hollow ? 'var(--accent)' : 'var(--surface-card)'}
                  strokeWidth={2.5}
                />
              ))}
          </g>
        ))}
        {shown && (
          <circle
            cx={shown.x}
            cy={shown.y}
            r={shown.r + 2.5}
            fill="none"
            stroke="var(--text-1)"
            strokeWidth={1.5}
            pointerEvents="none"
          />
        )}
      </svg>
      {shown && tooltip && (
        <div
          className="absolute z-10"
          style={{
            left: Math.min(Math.max(shown.x - TOOLTIP_WIDTH / 2, 0), W - TOOLTIP_WIDTH),
            width: TOOLTIP_WIDTH,
            top: below ? shown.y + shown.r + 8 : shown.y - shown.r - 8,
            transform: below ? undefined : 'translateY(-100%)',
            pointerEvents: pinned ? 'auto' : 'none',
          }}
        >
          {tooltip}
        </div>
      )}
    </div>
  );
}
