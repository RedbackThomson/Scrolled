import { useRef } from 'react';
import type { GrindScore } from '@scrolled/game-db/db/types';
import { GrindScoreGauge } from './GrindScoreGauge';
import { SpawnPointUnknown } from './SpawnPointUnknown';

/**
 * The right-edge score column of a map/mob row: the gauge, the unknown-spawn
 * marker, or an empty cell of the same width, so every row's gauge lines up.
 */
export function GrindScoreCell({
  score,
  mobName,
  spawnUnknown,
}: {
  score: GrindScore | undefined;
  mobName: string;
  spawnUnknown: boolean;
}) {
  const rowRef = useRef<HTMLElement | null>(null);
  return (
    <span
      ref={(el) => {
        rowRef.current = el?.closest('li') ?? null;
      }}
      className="inline-flex w-[30px] shrink-0 justify-center"
    >
      {score ? (
        <GrindScoreGauge score={score} mobName={mobName} anchorRef={rowRef} />
      ) : (
        spawnUnknown && <SpawnPointUnknown />
      )}
    </span>
  );
}

/** Keeps a row's hover-action slot when other rows in the list have one. */
export function RowActionSpacer() {
  return <span aria-hidden className="w-7 shrink-0" />;
}
