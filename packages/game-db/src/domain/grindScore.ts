import type { SpawnRateRule } from '../serverProfiles/types';

// How good a map is for farming one mob. The weights were fitted against a
// community guide's hand-picked farming maps and rounded; docs/grind_score.md
// has the derivation and how well it agrees with the guide.

export interface GrindInputs {
  /** Kills per minute for one lap of this mob's spawn points, at base speed. */
  killsPerMin: number;
  spawns: number;
  mapSpawns: number;
  /** Other mobs whose own simplest-best map (most spawns × share) is this one. */
  sharedBest: number;
  reachable: boolean;
  mobRate: number | null;
}

const UNREACHABLE_FACTOR = 0.05;

export function spawnShare(i: Pick<GrindInputs, 'spawns' | 'mapSpawns'>): number {
  return i.mapSpawns > 0 ? i.spawns / i.mapSpawns : 0;
}

/** How many live mobs a map holds per spawn point under a server's rule. */
export function spawnRateFactor(rule: SpawnRateRule, mobRate: number | null): number {
  if (mobRate === null || mobRate <= 0) return 1;
  switch (rule) {
    case 'ignore':
      return 1;
    case 'linear':
      return mobRate;
    case 'inverse-cap':
      return 2 / (1 + mobRate);
  }
}

// Share is raised to 1.5 because every other mob on the map is a kill that
// isn't the one you came for; it was the strongest single signal in the fit.
export function grindScore(i: GrindInputs, rule: SpawnRateRule): number {
  return (
    i.killsPerMin *
    spawnRateFactor(rule, i.mobRate) *
    spawnShare(i) ** 1.5 *
    2 ** i.sharedBest *
    (i.reachable ? 1 : UNREACHABLE_FACTOR)
  );
}

/**
 * The 0–100 rating players see, relative to the mob's best map. Rounds down so
 * only the best map shows 100, and any other map that scores at all shows at
 * least 1.
 */
export function grindRating(score: number, best: number): number {
  if (best <= 0 || score <= 0) return 0;
  if (score >= best) return 100;
  return Math.max(1, Math.min(99, Math.floor((100 * score) / best)));
}
