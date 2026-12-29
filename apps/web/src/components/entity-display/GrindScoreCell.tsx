import type { GrindScore } from '@scrolled/game-db/db/types';
import { GrindScoreGauge } from './GrindScoreGauge';
import { SpawnPointUnknown } from './SpawnPointUnknown';

/**
 * The right-edge score column of a map/mob row: the gauge, the unknown-spawn
 * marker, or an empty cell of the same width, so every row's gauge lines up.
 */
export function GrindScoreCell({
  score,
  spawnUnknown,
}: {
  score: GrindScore | undefined;
  spawnUnknown: boolean;
}) {
  return (
    <span className="inline-flex w-[30px] shrink-0 justify-center">
      {score ? <GrindScoreGauge score={score} /> : spawnUnknown && <SpawnPointUnknown />}
    </span>
  );
}

/** Keeps a row's hover-action slot when other rows in the list have one. */
export function RowActionSpacer() {
  return <span aria-hidden className="w-7 shrink-0" />;
}
