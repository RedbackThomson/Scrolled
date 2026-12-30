import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { GrindScore } from '@scrolled/game-db/db/types';
import { GrindScoreGauge } from './GrindScoreGauge';

function score(over: Partial<GrindScore> = {}): GrindScore {
  return {
    mapId: 1,
    mobId: 2,
    spawns: 6,
    mapSpawns: 10,
    stops: 3,
    lapSeconds: 20,
    killsPerMin: 14,
    respawnSeconds: 0,
    reachable: true,
    mobRate: 1,
    spawnRateFactor: 1,
    share: 0.6,
    sharedBest: 0,
    score: 5,
    rating: 81,
    best: false,
    ...over,
  };
}

describe('GrindScoreGauge', () => {
  it("says the score is relative to the mob's top map", () => {
    render(<GrindScoreGauge score={score()} mobName="Wild Boar" />);
    expect(
      screen.getByRole('button', { name: "This map is 81% as good as Wild Boar's top map" }),
    ).toBeTruthy();
  });

  it('names the top map plainly', () => {
    render(<GrindScoreGauge score={score({ rating: 100, best: true })} mobName="Wild Boar" />);
    expect(screen.getByRole('button', { name: "This is Wild Boar's top map" })).toBeTruthy();
  });
});
