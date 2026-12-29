import { describe, expect, it } from 'vitest';
import { rankTrainingSpots, type TrainingCandidate } from './trainingSpots';

let nextId = 1;
function mob(level: number, killsPerMin: number, exp = 10): TrainingCandidate {
  const id = nextId++;
  return {
    id,
    name: `Mob ${id}`,
    level,
    hp: 100,
    exp,
    percentile: exp,
    best: { mapId: id, killsPerMin, spawns: 5, reachable: true },
    busiestMapId: null,
  };
}

describe('rankTrainingSpots', () => {
  it('judges density against mobs near the same level', () => {
    const low = [mob(30, 40), mob(30, 40), mob(30, 40), mob(30, 10, 90)];
    const high = [mob(150, 12), mob(150, 12), mob(150, 12), mob(150, 10, 90)];
    const all = [...low, ...high];
    const at = (level: number) =>
      rankTrainingSpots(all, { level, above: 5, limit: 10, grind: true }).spots.map(
        (s) => s.mobs[0]!.exp,
      );
    // 10 kills a minute is sparse beside 40 but ordinary beside 12.
    expect(at(30)).toEqual([10, 10, 10]);
    expect(at(150)).toEqual([90, 10, 10, 10]);
  });

  it('skips maps a player cannot walk to', () => {
    const hidden = {
      ...mob(30, 40, 90),
      best: { mapId: 99, killsPerMin: 40, spawns: 5, reachable: false },
    };
    const got = rankTrainingSpots([hidden, mob(30, 40)], {
      level: 30,
      above: 5,
      limit: 5,
      grind: true,
    });
    expect(got.spots.map((s) => s.mapId)).not.toContain(99);
  });
});
