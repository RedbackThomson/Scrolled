import { ScoreBadge, ScoreBreakdown, type ScoreBreakdownRow } from '@scrolled/design';
import type { GrindScore } from '@scrolled/game-db/db/types';

/** A mob's grind score on one map, as a percentage of its best map, with the main facts on hover. */
export function GrindScoreBadge({ score }: { score: GrindScore }) {
  const headline = score.best
    ? 'The best map for this mob'
    : `${score.rating}% as good as the best map for this mob`;
  const rows: ScoreBreakdownRow[] = [
    { label: 'Kills per minute', value: Math.round(score.killsPerMin).toLocaleString() },
    { label: 'Spawns that are this mob', value: `${Math.round(score.share * 100)}%` },
  ];
  if (!score.reachable) {
    rows.push({ label: 'Hard to reach', value: 'No path from a town', warn: true });
  }
  return (
    <ScoreBadge
      value={score.rating}
      suffix="%"
      best={score.best}
      label={
        score.best ? 'Grind score 100%, the best map for this mob' : `Grind score: ${headline}`
      }
      details={<ScoreBreakdown title={headline} rows={rows} />}
    />
  );
}
