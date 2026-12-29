import { levelBand } from './mobComparison';

// Where a character might train: mobs that pay well for their level, grouped by
// the map that suits them best. The reasoning and the check against a community
// guide are in docs/training_suggestions.md.

/** How far above the player to look when the server sets no EXP level limit. */
export const DEFAULT_LEVELS_ABOVE = 10;
/** Start this far below the player, and widen by the same step while spots are scarce. */
export const LEVELS_BELOW_STEP = 5;
export const MAX_LEVELS_BELOW = 30;
/**
 * A mob is too sparse to farm when its best map allows fewer kills a minute,
 * as the grind score's lap model counts them, than this share of the median
 * among mobs near its level. Relative, because maps grow larger and sparser
 * as levels rise.
 */
export const MIN_DENSITY_SHARE = 0.6;

export interface TrainingCandidate {
  id: number;
  name: string;
  level: number;
  hp: number;
  exp: number;
  /** Its EXP-per-HP percentile among mobs near its level. */
  percentile: number;
  /** Its best map by grind score; null without grind data. */
  best: { mapId: number; killsPerMin: number; spawns: number; reachable: boolean } | null;
  /** Fallback map when there is no grind data: where it spawns most. */
  busiestMapId: number | null;
}

export interface RankedSpot {
  mapId: number | null;
  mobs: TrainingCandidate[];
}

export function levelsAbove(expLevelsAbove: number | null): number {
  return expLevelsAbove ?? DEFAULT_LEVELS_ABOVE;
}

/**
 * Most rewarding for their level first, dense enough to farm, one spot per
 * map. Widens below the player until `limit` spots are found or the floor is hit.
 */
export function rankTrainingSpots(
  candidates: TrainingCandidate[],
  opts: {
    level: number;
    above: number;
    limit: number;
    grind: boolean;
    minDensityShare?: number;
  },
): { spots: RankedSpot[]; minLevel: number; maxLevel: number } {
  const maxLevel = opts.level + opts.above;
  const dense = denseEnough(candidates, opts.minDensityShare ?? MIN_DENSITY_SHARE);
  let spots: RankedSpot[] = [];
  let minLevel = Math.max(1, opts.level - LEVELS_BELOW_STEP);
  for (let below = LEVELS_BELOW_STEP; below <= MAX_LEVELS_BELOW; below += LEVELS_BELOW_STEP) {
    minLevel = Math.max(1, opts.level - below);
    spots = spotsIn(candidates, minLevel, maxLevel, opts.grind ? dense : null).slice(0, opts.limit);
    if (spots.length >= opts.limit || minLevel === 1) break;
  }
  return { spots, minLevel, maxLevel };
}

/** Mobs whose reachable best map is dense enough for their level band (see `MIN_DENSITY_SHARE`). */
function denseEnough(candidates: TrainingCandidate[], share: number): Set<number> {
  const placed = candidates.filter((c) => c.best !== null && c.best.reachable);
  const out = new Set<number>();
  for (const c of placed) {
    const { peers } = levelBand(placed, c.level);
    const kpm = peers.map((p) => p.best!.killsPerMin).sort((a, b) => a - b);
    const mid = kpm.length >> 1;
    const median = kpm.length % 2 ? kpm[mid]! : (kpm[mid - 1]! + kpm[mid]!) / 2;
    if (c.best!.killsPerMin >= share * median) out.add(c.id);
  }
  return out;
}

function spotsIn(
  candidates: TrainingCandidate[],
  minLevel: number,
  maxLevel: number,
  dense: ReadonlySet<number> | null,
): RankedSpot[] {
  const eligible = candidates
    .filter((c) => c.level >= minLevel && c.level <= maxLevel)
    .filter((c) => dense === null || dense.has(c.id))
    .sort(
      (a, b) =>
        b.percentile - a.percentile ||
        b.exp / b.hp - a.exp / a.hp ||
        b.level - a.level ||
        a.id - b.id,
    );
  const byMap = new Map<string, RankedSpot>();
  for (const c of eligible) {
    const mapId = dense ? c.best!.mapId : c.busiestMapId;
    const key = mapId === null ? `mob:${c.id}` : `map:${mapId}`;
    const spot = byMap.get(key);
    if (spot) spot.mobs.push(c);
    else byMap.set(key, { mapId, mobs: [c] });
  }
  return [...byMap.values()];
}
