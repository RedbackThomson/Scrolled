import { describe, expect, it } from 'vitest';
import { grindRating, grindScore, spawnRateFactor } from './grindScore';

const base = {
  killsPerMin: 20,
  spawns: 10,
  mapSpawns: 10,
  sharedBest: 0,
  reachable: true,
  mobRate: 2,
};

describe('spawnRateFactor', () => {
  it('applies each server rule', () => {
    expect(spawnRateFactor('ignore', 2)).toBe(1);
    expect(spawnRateFactor('linear', 2)).toBe(2);
    expect(spawnRateFactor('inverse-cap', 3)).toBe(0.5);
  });

  it('treats a missing mobRate as neutral', () => {
    expect(spawnRateFactor('linear', null)).toBe(1);
    expect(spawnRateFactor('inverse-cap', 0)).toBe(1);
  });
});

describe('grindScore', () => {
  it('is kills per minute on a pure, reachable map', () => {
    expect(grindScore(base, 'ignore')).toBe(20);
  });

  it('weights share of spawns at the power of 1.5', () => {
    expect(grindScore({ ...base, mapSpawns: 40 }, 'ignore')).toBeCloseTo(20 * 0.25 ** 1.5);
  });

  it('doubles per other mob whose best map this is', () => {
    expect(grindScore({ ...base, sharedBest: 2 }, 'ignore')).toBe(80);
  });

  it('all but rules out unreachable maps', () => {
    expect(grindScore({ ...base, reachable: false }, 'ignore')).toBe(1);
  });

  it('follows the spawn-rate rule', () => {
    expect(grindScore(base, 'linear')).toBe(40);
  });
});

describe('grindRating', () => {
  it('gives only the best map 100', () => {
    expect(grindRating(10, 10)).toBe(100);
    expect(grindRating(9.999, 10)).toBe(99);
  });

  it('never rounds a scoring map down to 0', () => {
    expect(grindRating(0.001, 10)).toBe(1);
    expect(grindRating(0, 10)).toBe(0);
  });
});
