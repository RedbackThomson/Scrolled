// Ranks a mob against the monsters near its level. Two halves:
//   - the population: which mobs are fair to compare at all (real, reachable,
//     non-boss, not a placeholder or copy), decided by rules only;
//   - the scoring: each mob's standing inside its own level band, plus a z-score
//     rule that flags stat oddities without removing them from the chart.
// The rationale and the data behind the thresholds are in
// `docs/mob_comparison.md`.

export type MobComparisonMetric = 'exp-per-hp' | 'exp';

export const MOB_COMPARISON_METRICS: readonly MobComparisonMetric[] = ['exp-per-hp', 'exp'];
export const DEFAULT_MOB_COMPARISON_METRIC: MobComparisonMetric = 'exp-per-hp';

export function isMobComparisonMetric(v: unknown): v is MobComparisonMetric {
  return MOB_COMPARISON_METRICS.includes(v as MobComparisonMetric);
}

export interface ComparableMob {
  id: number;
  name: string;
  level: number;
  hp: number;
  exp: number;
}

interface MetricSpec {
  value: (m: ComparableMob) => number;
  /** Score in log space; right for stats that span orders of magnitude. */
  log: boolean;
  higherIsBetter: boolean;
}

export const MOB_COMPARISON_METRIC_SPECS: Record<MobComparisonMetric, MetricSpec> = {
  'exp-per-hp': { value: (m) => m.exp / m.hp, log: true, higherIsBetter: true },
  exp: { value: (m) => m.exp, log: true, higherIsBetter: true },
};

/**
 * - `oddity`: stats unlike any real mob at its level (quest props, scripted
 *   objectives). Drawn hollow, not ranked, left out of every percentile.
 * - `rewarding`: a real mob that pays far above its band. Stays in comparisons.
 */
export type MobComparisonStatus = 'normal' | 'rewarding' | 'oddity';

export type MobComparisonVerdict = 'much-better' | 'better' | 'average' | 'worse' | 'much-worse';

export interface ScoredMob extends ComparableMob {
  value: number;
  status: MobComparisonStatus;
}

export interface MobComparison {
  metric: MobComparisonMetric;
  /** Every comparable mob scored under `metric`, in id order. */
  population: ScoredMob[];
  subject: ScoredMob;
  /** Level range actually compared: the mob's 5-level bracket, widened where monsters are sparse. */
  band: { lo: number; hi: number };
  /** Every population member inside `band`, the subject and oddities included. */
  peerIds: number[];
  /** How many peers the subject's percentile is computed over. */
  comparedCount: number;
  /** Share of compared peers the subject beats, 0–100; null for an oddity. */
  percentile: number | null;
  verdict: MobComparisonVerdict | null;
  /** Each non-oddity peer's standing within `band`, keyed by mob id. */
  peerPercentiles: Record<number, number>;
}

/** Map id blocks (id / 1,000,000) that hold event, party and minigame maps. */
export const EVENT_MAP_BLOCKS: ReadonlySet<number> = new Set([109, 749, 889, 960, 970, 980]);
/** A further event range, as [first, end). */
export const EVENT_MAP_RANGE = [925_020_000, 925_040_000] as const;

export function isEventMap(mapId: number): boolean {
  return (
    EVENT_MAP_BLOCKS.has(Math.floor(mapId / 1_000_000)) ||
    (mapId >= EVENT_MAP_RANGE[0] && mapId < EVENT_MAP_RANGE[1])
  );
}

// Test, dummy and region-variant names; these copy a real mob's stats.
const TAGGED_NAME = /(\((JP|PC)\)|\[A\]|summon|test|dummy|debug|gm |event|^$)/i;

/** The 93xxxxx block holds quest and party-quest instance copies of real mobs. */
function isInstanceCopy(id: number): boolean {
  return Math.floor(id / 100_000) === 93;
}

export interface PopulationSource {
  mobs: {
    id: number;
    name: string;
    level: number | null;
    hp: number | null;
    exp: number | null;
    /** Boss by behaviour (`domain/mobBoss`), not the raw flag. */
    actsAsBoss: boolean;
  }[];
  spawns: { mobId: number; mapId: number }[];
  summons: { parentId: number; childId: number }[];
}

/**
 * The mobs fair to compare, in id order. A mob counts when it is reachable:
 * it spawns on a non-event map, or a reachable mob summons or revives into it.
 * Spawning nowhere isn't junk by itself (summoned mobs never spawn), so
 * unreached mobs are left out only because nothing vouches for them.
 */
export function selectComparablePopulation(src: PopulationSource): ComparableMob[] {
  const reachable = new Set<number>();
  for (const s of src.spawns) if (!isEventMap(s.mapId)) reachable.add(s.mobId);
  const children = new Map<number, number[]>();
  for (const s of src.summons) {
    const list = children.get(s.parentId) ?? [];
    list.push(s.childId);
    children.set(s.parentId, list);
  }
  const queue = [...reachable];
  while (queue.length) {
    for (const child of children.get(queue.pop()!) ?? []) {
      if (!reachable.has(child)) {
        reachable.add(child);
        queue.push(child);
      }
    }
  }

  const seen = new Set<string>();
  const out: ComparableMob[] = [];
  for (const m of [...src.mobs].sort((a, b) => a.id - b.id)) {
    const name = m.name.trim();
    const level = m.level ?? 0;
    const hp = m.hp ?? 0;
    const exp = m.exp ?? 0;
    // Any lower-id mob with the same stats makes this a copy, even one that is itself excluded.
    const key = `${name.toLowerCase()}|${level}|${hp}|${exp}`;
    const duplicate = seen.has(key);
    seen.add(key);
    if (
      exp <= 1 ||
      hp <= 1 ||
      m.actsAsBoss ||
      !reachable.has(m.id) ||
      TAGGED_NAME.test(name) ||
      duplicate ||
      isInstanceCopy(m.id)
    ) {
      continue;
    }
    out.push({ id: m.id, name, level, hp, exp });
  }
  return out;
}

export const LEVEL_BRACKET = 5;
const MIN_PEERS = 25;
const MAX_WIDEN = 6;
const OUTLIER_Z = 3;
// Quest objects and props sit orders of magnitude below real mobs on HP.
const ODD_HP_FRACTION = 0.1;

/**
 * The fixed 5-level bracket holding `level` (10–14, 15–19, …), so every mob at
 * a given level is compared with the same set. Where it holds fewer than 25
 * mobs, the brackets either side are added, one pair at a time.
 */
export function levelBand<T extends { level: number }>(
  population: T[],
  level: number,
): { peers: T[]; lo: number; hi: number } {
  const start = Math.floor(level / LEVEL_BRACKET) * LEVEL_BRACKET;
  for (let k = 0; ; k++) {
    const lo = Math.max(1, start - k * LEVEL_BRACKET);
    const hi = start + LEVEL_BRACKET - 1 + k * LEVEL_BRACKET;
    const peers = population.filter((x) => x.level >= lo && x.level <= hi);
    if (peers.length >= MIN_PEERS || k >= MAX_WIDEN) return { peers, lo, hi };
  }
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/**
 * Score every mob against its own band. Oddity and "rewarding" are per metric:
 * a prop with an ordinary EXP value only stands out on EXP per HP.
 */
export function scoreMobs(population: ComparableMob[], metric: MobComparisonMetric): ScoredMob[] {
  const spec = MOB_COMPARISON_METRIC_SPECS[metric];
  const t = (m: ComparableMob) => (spec.log ? Math.log10(spec.value(m)) : spec.value(m));
  return population.map((m) => {
    const { peers } = levelBand(population, m.level);
    const xs = peers.map(t);
    const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
    const sd = Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / xs.length) || 1;
    // z points the "better" way, so the rules below read the same for every metric.
    const z = ((t(m) - mean) / sd) * (spec.higherIsBetter ? 1 : -1);
    let status: MobComparisonStatus = 'normal';
    if (z < -OUTLIER_Z) status = 'oddity';
    else if (z > OUTLIER_Z) {
      const tinyHp = m.hp < ODD_HP_FRACTION * median(peers.map((p) => p.hp));
      status = tinyHp ? 'oddity' : 'rewarding';
    }
    return { ...m, value: spec.value(m), status };
  });
}

/** Share of `others` that `value` beats in the metric's better direction, 0–100. */
export function percentileOf(
  value: number,
  others: { value: number }[],
  metric: MobComparisonMetric,
): number {
  const higher = MOB_COMPARISON_METRIC_SPECS[metric].higherIsBetter;
  const beaten = others.filter((p) => (higher ? p.value < value : p.value > value));
  return Math.round((100 * beaten.length) / Math.max(1, others.length));
}

export function verdictFor(percentile: number): MobComparisonVerdict {
  if (percentile >= 90) return 'much-better';
  if (percentile >= 70) return 'better';
  if (percentile > 30) return 'average';
  if (percentile > 10) return 'worse';
  return 'much-worse';
}

/**
 * A scored mob's percentile within its own band: the number its page shows.
 * Null for an oddity, which isn't ranked.
 */
export function bandPercentile(
  scored: ScoredMob[],
  mob: ScoredMob,
  metric: MobComparisonMetric,
): number | null {
  if (mob.status === 'oddity') return null;
  const { peers } = levelBand(scored, mob.level);
  const counted = peers.filter((p) => p.status !== 'oddity' && p.id !== mob.id);
  return percentileOf(mob.value, counted, metric);
}

/** Rank `mobId` within its band, or null when it isn't in the population. */
export function compareMob(
  population: ComparableMob[],
  mobId: number,
  metric: MobComparisonMetric,
): MobComparison | null {
  const scored = scoreMobs(population, metric);
  const subject = scored.find((m) => m.id === mobId);
  if (!subject) return null;
  const { peers, lo, hi } = levelBand(scored, subject.level);
  const counted = peers.filter((p) => p.status !== 'oddity');
  const standing = (m: ScoredMob) =>
    percentileOf(
      m.value,
      counted.filter((p) => p.id !== m.id),
      metric,
    );
  const percentile = bandPercentile(scored, subject, metric);
  return {
    metric,
    population: scored,
    subject,
    band: { lo, hi },
    peerIds: peers.map((p) => p.id),
    comparedCount: counted.filter((p) => p.id !== subject.id).length,
    percentile,
    verdict: percentile === null ? null : verdictFor(percentile),
    peerPercentiles: Object.fromEntries(counted.map((p) => [p.id, standing(p)])),
  };
}
