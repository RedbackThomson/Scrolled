import { ScoreBadge, ScoreBreakdown, type ScoreBreakdownRow } from '@scrolled/design';
import type { GrindScore } from '@scrolled/game-db/db/types';

/** A mob's grind score on one map, with the inputs behind it on hover. */
export function GrindScoreBadge({ score }: { score: GrindScore }) {
  const rows: ScoreBreakdownRow[] = [
    { label: 'Kills per minute', value: score.killsPerMin.toFixed(1) },
    {
      label: 'Share of spawns',
      value: `${Math.round(score.share * 100)}% (${score.spawns} of ${score.mapSpawns})`,
    },
  ];
  if (score.mobRate !== null && score.mobRate !== 1) {
    rows.push({
      label: 'Spawn rate',
      value:
        score.spawnRateFactor === 1
          ? `×${formatRate(score.mobRate)}, not counted`
          : `×${formatRate(score.spawnRateFactor)}`,
    });
  }
  if (score.sharedBest > 0) {
    rows.push({
      label: 'Best map for',
      value: `${score.sharedBest} other ${score.sharedBest === 1 ? 'mob' : 'mobs'}`,
    });
  }
  rows.push({
    label: 'Reachable on foot',
    value: score.reachable ? 'Yes' : 'No',
    warn: !score.reachable,
  });
  return (
    <ScoreBadge
      value={score.rating}
      best={score.best}
      label={
        score.best
          ? 'Grind score 100, the best map for this mob'
          : `Grind score ${score.rating} of 100`
      }
      details={
        <ScoreBreakdown
          title={score.best ? 'Best map to grind' : `Grind score ${score.rating}`}
          subtitle="Out of 100, compared with this mob's best map."
          rows={rows}
          footnote={
            score.reachable
              ? 'Kills per minute is one lap of its spawns at base speed.'
              : "You can't walk here from a town, so it scores far lower."
          }
        />
      }
    />
  );
}

function formatRate(n: number): string {
  return Number(n.toFixed(2)).toString();
}
