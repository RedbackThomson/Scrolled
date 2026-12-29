import { describe, expect, it } from 'vitest';
import {
  compareMob,
  isEventMap,
  levelBand,
  percentileOf,
  scoreMobs,
  selectComparablePopulation,
  verdictFor,
  type ComparableMob,
  type PopulationSource,
} from './mobComparison';

type SourceMob = PopulationSource['mobs'][number];

function mob(id: number, overrides: Partial<SourceMob> = {}): SourceMob {
  return { id, name: `Mob ${id}`, level: 10, hp: 100, exp: 10, isBoss: false, ...overrides };
}

function populationIds(src: Partial<PopulationSource>): number[] {
  return selectComparablePopulation({ mobs: [], spawns: [], summons: [], ...src }).map((m) => m.id);
}

describe('selectComparablePopulation', () => {
  const spawnsFor = (...ids: number[]) => ids.map((mobId) => ({ mobId, mapId: 100_000_000 }));

  it('keeps ordinary mobs that spawn on a regular map', () => {
    expect(populationIds({ mobs: [mob(1), mob(2)], spawns: spawnsFor(1, 2) })).toEqual([1, 2]);
  });

  it('drops placeholder stats and bosses', () => {
    const mobs = [
      mob(1, { exp: 1 }),
      mob(2, { exp: null }),
      mob(3, { hp: 1 }),
      mob(4, { isBoss: true }),
      mob(5),
    ];
    expect(populationIds({ mobs, spawns: spawnsFor(1, 2, 3, 4, 5) })).toEqual([5]);
  });

  it('drops mobs that only spawn on event maps', () => {
    expect(isEventMap(109_010_000)).toBe(true);
    expect(isEventMap(925_020_100)).toBe(true);
    expect(isEventMap(925_100_000)).toBe(false);
    const spawns = [
      { mobId: 1, mapId: 109_010_000 },
      { mobId: 2, mapId: 109_010_000 },
      { mobId: 2, mapId: 101_000_000 },
    ];
    expect(populationIds({ mobs: [mob(1), mob(2)], spawns })).toEqual([2]);
  });

  it('reaches mobs summoned or revived by a reachable mob, transitively', () => {
    const boss = mob(1, { isBoss: true });
    const summons = [
      { parentId: 1, childId: 2 },
      { parentId: 2, childId: 3 },
      { parentId: 9, childId: 4 },
    ];
    const mobs = [boss, mob(2), mob(3), mob(4), mob(9)];
    expect(populationIds({ mobs, spawns: spawnsFor(1), summons })).toEqual([2, 3]);
  });

  it('drops tagged names, exact stat copies and instance copies', () => {
    const mobs = [
      mob(1, { name: 'Snail' }),
      mob(2, { name: 'snail ' }),
      mob(3, { name: 'Snail (JP)' }),
      mob(4, { name: 'Dummy' }),
      mob(9_300_001, { name: 'Copy' }),
      mob(5, { name: 'Snail', hp: 120 }),
    ];
    const spawns = spawnsFor(1, 2, 3, 4, 5, 9_300_001);
    expect(populationIds({ mobs, spawns })).toEqual([1, 5]);
  });

  it('treats a copy of an excluded mob as a copy', () => {
    const mobs = [mob(1, { name: 'Snail' }), mob(2, { name: 'Snail' })];
    expect(populationIds({ mobs, spawns: spawnsFor(2) })).toEqual([]);
  });
});

// 30 ordinary mobs at one level: EXP/HP spread evenly between 0.08 and 0.12.
function band(level = 20, start = 1): ComparableMob[] {
  return Array.from({ length: 30 }, (_, i) => ({
    id: start + i,
    name: `Mob ${start + i}`,
    level,
    hp: 1000,
    exp: 80 + Math.round((40 * i) / 29),
  }));
}

describe('levelBand', () => {
  it('uses ±5 levels when there are enough peers', () => {
    const pop = [...band(20), { id: 99, name: 'Far', level: 26, hp: 1, exp: 1 }];
    expect(levelBand(pop, 20).width).toBe(5);
    expect(levelBand(pop, 20).peers).toHaveLength(30);
  });

  it('widens in steps of 5 until there are 25 peers', () => {
    const pop = [...band(20).slice(0, 20), ...band(31, 100).slice(0, 5)];
    expect(levelBand(pop, 20).width).toBe(15);
    expect(levelBand(pop, 20).peers).toHaveLength(25);
  });

  it('stops widening at 30 levels', () => {
    expect(levelBand(band(20).slice(0, 3), 20).width).toBe(30);
  });
});

describe('percentiles and verdicts', () => {
  it('counts the share of peers beaten', () => {
    const others = [1, 2, 3, 4].map((value) => ({ value }));
    expect(percentileOf(3.5, others, 'exp')).toBe(75);
    expect(percentileOf(3, others, 'exp')).toBe(50);
  });

  it.each([
    [95, 'much-better'],
    [90, 'much-better'],
    [70, 'better'],
    [50, 'average'],
    [31, 'average'],
    [30, 'worse'],
    [11, 'worse'],
    [10, 'much-worse'],
  ] as const)('%i → %s', (pct, verdict) => {
    expect(verdictFor(pct)).toBe(verdict);
  });
});

describe('scoreMobs', () => {
  it('marks a far-low mob as an oddity', () => {
    const pop = [...band(), { id: 50, name: 'Prop', level: 20, hp: 1000, exp: 2 }];
    const scored = scoreMobs(pop, 'exp-per-hp');
    expect(scored.find((m) => m.id === 50)!.status).toBe('oddity');
    expect(scored.filter((m) => m.status !== 'normal')).toHaveLength(1);
  });

  it('marks a far-high mob with ordinary HP as rewarding', () => {
    const pop = [...band(), { id: 50, name: 'Jackpot', level: 20, hp: 1000, exp: 2000 }];
    expect(scoreMobs(pop, 'exp-per-hp').find((m) => m.id === 50)!.status).toBe('rewarding');
  });

  it('marks a far-high mob with tiny HP as an oddity', () => {
    const pop = [...band(), { id: 50, name: 'Crate', level: 20, hp: 20, exp: 40 }];
    expect(scoreMobs(pop, 'exp-per-hp').find((m) => m.id === 50)!.status).toBe('oddity');
  });

  it('scores each metric on its own', () => {
    const pop = [...band(), { id: 50, name: 'Crate', level: 20, hp: 20, exp: 100 }];
    expect(scoreMobs(pop, 'exp-per-hp').find((m) => m.id === 50)!.status).toBe('oddity');
    expect(scoreMobs(pop, 'exp').find((m) => m.id === 50)!.status).toBe('normal');
  });
});

describe('compareMob', () => {
  it('ranks the subject within its band', () => {
    const pop = [...band(20), ...band(40, 100)];
    const top = compareMob(pop, 30, 'exp-per-hp')!;
    expect(top.band).toEqual({ lo: 15, hi: 25 });
    expect(top.comparedCount).toBe(29);
    expect(top.percentile).toBe(100);
    expect(top.verdict).toBe('much-better');
    expect(top.peerIds).toHaveLength(30);
    expect(top.population).toHaveLength(60);
    expect(compareMob(pop, 1, 'exp-per-hp')!.verdict).toBe('much-worse');
  });

  it('leaves oddities out of percentiles and does not rank them', () => {
    const pop = [...band(), { id: 50, name: 'Prop', level: 20, hp: 1000, exp: 2 }];
    const odd = compareMob(pop, 50, 'exp-per-hp')!;
    expect(odd.percentile).toBeNull();
    expect(odd.verdict).toBeNull();
    expect(odd.peerPercentiles[50]).toBeUndefined();
    const lowest = compareMob(pop, 1, 'exp-per-hp')!;
    expect(lowest.comparedCount).toBe(29);
    expect(lowest.percentile).toBe(0);
    expect(lowest.peerPercentiles[30]).toBe(100);
  });

  it('returns null for a mob outside the population', () => {
    expect(compareMob(band(), 999, 'exp')).toBeNull();
  });
});
