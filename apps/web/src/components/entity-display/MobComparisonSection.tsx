import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  ChevronsDownUp,
  ChevronUp,
  Gauge,
  HelpCircle,
  Sparkles,
  TriangleAlert,
} from 'lucide-react';
import {
  BEESWARM_COMPACT_WIDTH,
  Beeswarm,
  Button,
  ChartLegend,
  ChartTooltip,
  Chip,
  SectionHeader,
  Segmented,
  VerdictCard,
  useElementWidth,
  type BeeswarmRow,
  type ChartLegendItem,
} from '@scrolled/design';
import {
  DEFAULT_MOB_COMPARISON_METRIC,
  MOB_COMPARISON_METRICS,
  type MobComparisonMetric,
  type MobComparisonVerdict,
  type ScoredMob,
  LEVEL_BRACKET,
} from '@scrolled/game-db/domain/mobComparison';
import { EntityAvatar } from '@/components/entity-display/EntityAvatar';
import { useComparisonMetric, useMobComparison } from '@/hooks/useMobComparison';

/** Anchor the palette scrolls to. */
export const MOB_COMPARISON_ANCHOR = 'nearby-monsters';

interface MetricCopy {
  label: string;
  unit: string;
  format: (v: number) => string;
  tickSteps: number[];
  log: boolean;
  verdicts: Record<MobComparisonVerdict, string>;
}

const compact = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 });

const METRIC_COPY: Record<MobComparisonMetric, MetricCopy> = {
  'exp-per-hp': {
    label: 'EXP per HP',
    unit: 'EXP/HP',
    format: (v) => v.toLocaleString(undefined, { maximumFractionDigits: 3 }),
    tickSteps: [1, 1.5, 2, 3, 5, 7],
    log: true,
    verdicts: {
      'much-better': 'Much more efficient',
      better: 'More efficient',
      average: 'About average',
      worse: 'Less efficient',
      'much-worse': 'Much less efficient',
    },
  },
  exp: {
    label: 'EXP',
    unit: 'EXP',
    format: (v) => (v >= 10_000 ? compact.format(v) : v.toLocaleString()),
    tickSteps: [1, 2, 5],
    log: true,
    verdicts: {
      'much-better': 'Much more EXP',
      better: 'More EXP',
      average: 'About average',
      worse: 'Less EXP',
      'much-worse': 'Much less EXP',
    },
  },
};

const MAX_EXTRA_ROWS = 2;

// "Top 9%" reads faster than a percentile and fits one line at tooltip width.
function standing(pct: number) {
  return pct >= 50 ? `Top ${Math.max(1, 100 - pct)}%` : `Bottom ${Math.max(1, pct)}%`;
}

const bandHelp = (m: MetricCopy) =>
  'Compared with monsters in the same 5-level bracket (Lvl 10–14, 15–19 and so on). Where a ' +
  'bracket has fewer than 25 monsters, the brackets either side are added until there are ' +
  `enough. The axis is ${m.label}` +
  (m.log ? ' on a log scale.' : '.');

function mobHref(id: number, metric: MobComparisonMetric) {
  return metric === DEFAULT_MOB_COMPARISON_METRIC ? `/mobs/${id}` : `/mobs/${id}?metric=${metric}`;
}

/**
 * How a mob ranks against comparable monsters near its level, with the
 * beeswarm behind the verdict. Renders nothing for mobs outside the comparison
 * population (bosses, placeholders, unreached mobs).
 */
export function MobComparisonSection({
  mobId,
  embedded = false,
}: {
  mobId: number;
  /** Sits inside an existing panel (the mobile Info tab), so it drops its own card surface. */
  embedded?: boolean;
}) {
  const [metricKey, setMetric] = useComparisonMetric();
  const { data: comparison } = useMobComparison(mobId);
  const [ref, width] = useElementWidth<HTMLElement>();
  const [lower, setLower] = useState(0);
  const [higher, setHigher] = useState(0);
  const navigate = useNavigate();
  const byId = useMemo(() => new Map(comparison?.population.map((m) => [m.id, m])), [comparison]);

  if (!comparison) return null;
  const metric = METRIC_COPY[metricKey];
  const { subject: mob, band, peerPercentiles } = comparison;
  const { lo, hi } = band;
  const narrow = width > 0 && width < BEESWARM_COMPACT_WIDTH;
  // Rows beyond the compared range are single brackets, so they line up with other mobs' pages.
  const span = LEVEL_BRACKET;
  const maxLevel = Math.max(...comparison.population.map((m) => m.level));
  const peerIds = new Set(comparison.peerIds);

  const toRow = (start: number, end: number, main = false): BeeswarmRow => ({
    key: start,
    label: `Lvl ${start}–${end}`,
    highlight: main,
    dots: comparison.population
      // The main row holds exactly the compared set, so neighbouring rows tile without overlap.
      .filter((m) => (main ? peerIds.has(m.id) : m.level >= start && m.level <= end))
      .map((m) => ({ id: m.id, value: m.value, hollow: m.status === 'oddity' })),
  });
  const lowerRows: BeeswarmRow[] = [];
  for (let k = 1; k <= lower && lo - (k - 1) * span > 1; k++) {
    lowerRows.unshift(toRow(Math.max(1, lo - k * span), lo - (k - 1) * span - 1));
  }
  const higherRows: BeeswarmRow[] = [];
  for (let k = 1; k <= higher && hi + (k - 1) * span < maxLevel; k++) {
    higherRows.push(toRow(hi + (k - 1) * span + 1, hi + k * span));
  }
  const rows = [...lowerRows, toRow(lo, hi, true), ...higherRows];
  const canLower = lower < MAX_EXTRA_ROWS && lo - lower * span > 1;
  const canHigher = higher < MAX_EXTRA_ROWS && hi + higher * span < maxLevel;
  const expanded = lowerRows.length + higherRows.length > 0;
  const anyOddity = rows.some((row) => row.dots.some((d) => d.hollow));

  const legend: ChartLegendItem[] = [
    { swatch: 'focus', label: mob.name },
    { swatch: 'peer', label: `${comparison.comparedCount} compared` },
    ...(expanded ? [{ swatch: 'muted' as const, label: 'Other levels' }] : []),
    ...(anyOddity ? [{ swatch: 'hollow' as const, label: 'Unusual stats, not counted' }] : []),
  ];

  const metricSwitch = (
    <Segmented
      size="sm"
      value={metricKey}
      onChange={(v) => setMetric(v as MobComparisonMetric)}
      options={MOB_COMPARISON_METRICS.map((key) => ({
        value: key,
        label: METRIC_COPY[key].unit,
        title: METRIC_COPY[key].label,
      }))}
    />
  );

  const renderTooltip = (
    m: ScoredMob,
    { pinned, highlighted, close }: { pinned: boolean; highlighted: boolean; close: () => void },
  ) => {
    const pct = highlighted && m.status !== 'oddity' ? peerPercentiles[m.id] : undefined;
    return (
      <ChartTooltip
        media={<EntityAvatar entity="mob" id={m.id} size={44} alt={m.name} />}
        title={m.name}
        titleAdornment={
          m.status === 'rewarding' && (
            <Sparkles
              className="h-3 w-3 shrink-0 text-[var(--gold)]"
              aria-label="Unusually rewarding"
            />
          )
        }
        footer={
          pinned && (
            <Link
              to={mobHref(m.id, metricKey)}
              onClick={close}
              className="block truncate font-semibold underline"
            >
              Open {m.name}
            </Link>
          )
        }
      >
        <p className="flex gap-3 whitespace-nowrap opacity-80">
          <span>Lvl {m.level}</span>
          <span>{m.hp.toLocaleString()} HP</span>
          <span>{m.exp.toLocaleString()} EXP</span>
        </p>
        <p className="flex gap-3 whitespace-nowrap">
          <span className="opacity-80">
            {metric.format(m.value)} {metric.unit}
          </span>
          {m.status === 'oddity' ? (
            <span className="opacity-80">Not counted</span>
          ) : pct !== undefined ? (
            <span className="font-semibold">{standing(pct)}</span>
          ) : null}
        </p>
      </ChartTooltip>
    );
  };

  return (
    <section ref={ref} id={MOB_COMPARISON_ANCHOR} className="scroll-mt-20 space-y-2">
      <SectionHeader
        icon={embedded ? undefined : Gauge}
        title="Compared with nearby monsters"
        size={embedded ? 'panel' : 'section'}
        action={narrow ? undefined : metricSwitch}
      />
      {narrow && metricSwitch}
      <VerdictCard
        embedded={embedded}
        verdict={comparison.verdict === null ? 'Not compared' : metric.verdicts[comparison.verdict]}
        summary={
          comparison.percentile === null ? (
            <>Its stats are unusual for its level, like a quest object, so it isn&apos;t ranked.</>
          ) : (
            <>
              <span className="text-foreground font-semibold">
                {standing(comparison.percentile)}
              </span>{' '}
              for {metric.label} at Lvl {lo}–{hi}.
            </>
          )
        }
        badges={
          mob.status === 'rewarding' ? (
            <Chip tone="gold" icon={Sparkles}>
              Unusually rewarding
            </Chip>
          ) : mob.status === 'oddity' ? (
            <Chip tone="neutral" icon={TriangleAlert}>
              Unusual stats
            </Chip>
          ) : undefined
        }
      >
        {canLower && (
          <Button variant="ghost" size="sm" icon={ChevronUp} onClick={() => setLower(lower + 1)}>
            {narrow ? 'Lower levels' : 'Show lower levels'}
          </Button>
        )}
        <Beeswarm
          rows={rows}
          log={metric.log}
          formatTick={metric.format}
          tickSteps={metric.tickSteps}
          focusId={mob.id}
          aria-label={`${metric.label} of ${mob.name} compared with monsters at Lvl ${lo}–${hi}`}
          onDotClick={(d) => navigate(mobHref(d.id, metricKey))}
          renderTooltip={(d, ctx) => {
            const m = byId.get(d.id);
            return m ? renderTooltip(m, ctx) : null;
          }}
        />
        {(canHigher || expanded) && (
          <div className="flex flex-wrap items-center gap-2">
            {canHigher && (
              <Button
                variant="ghost"
                size="sm"
                icon={ChevronDown}
                onClick={() => setHigher(higher + 1)}
              >
                {narrow ? 'Higher levels' : 'Show higher levels'}
              </Button>
            )}
            {expanded && (
              <Button
                variant="ghost"
                size="sm"
                icon={ChevronsDownUp}
                onClick={() => {
                  setLower(0);
                  setHigher(0);
                }}
              >
                {narrow ? 'Collapse' : `Show only Lvl ${lo}–${hi}`}
              </Button>
            )}
          </div>
        )}
        <ChartLegend
          items={legend}
          trailing={
            <>
              {metric.label}
              <span
                title={bandHelp(metric)}
                aria-label={bandHelp(metric)}
                className="inline-flex cursor-help"
              >
                <HelpCircle className="h-3 w-3" />
              </span>
            </>
          }
        />
      </VerdictCard>
    </section>
  );
}
