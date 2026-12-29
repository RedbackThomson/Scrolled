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
  it('names the score plainly', () => {
    render(<GrindScoreGauge score={score()} />);
    expect(screen.getByRole('button', { name: '81% grind score' })).toBeTruthy();
  });

  it('marks the best map briefly', () => {
    render(<GrindScoreGauge score={score({ rating: 100, best: true })} />);
    expect(screen.getByRole('button', { name: '100% grind score · Best map' })).toBeTruthy();
  });
});
