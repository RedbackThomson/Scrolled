import { ScoreBreakdown, ScoreGauge, type ScoreBreakdownRow } from '@scrolled/design';
import type { RefObject } from 'react';
import type { GrindScore } from '@scrolled/game-db/db/types';

/** A mob's grind score on one map, as a percentage of its best map, with the main facts on hover. */
export function GrindScoreGauge({
  score,
  mobName,
  anchorRef,
}: {
  score: GrindScore;
  mobName: string;
  /** The row to open the details beside. */
  anchorRef?: RefObject<HTMLElement | null>;
}) {
  const headline = score.best
    ? `This is ${mobName}'s top map`
    : `This map is ${score.rating}% as good as ${mobName}'s top map`;
  const rows: ScoreBreakdownRow[] = [
    { label: 'Kills per minute', value: Math.round(score.killsPerMin).toLocaleString() },
    { label: 'Spawns that are this mob', value: `${Math.round(score.share * 100)}%` },
  ];
  if (!score.reachable) {
    rows.push({ label: 'Hard to reach', value: 'No path from a town', warn: true });
  }
  return (
    <ScoreGauge
      value={score.rating}
      best={score.best}
      label={headline}
      details={<ScoreBreakdown title={headline} rows={rows} />}
      anchorRef={anchorRef}
    />
  );
}
