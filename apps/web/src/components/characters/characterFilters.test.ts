import { describe, expect, it } from 'vitest';
import type { CharacterRecord } from '@/db/user';
import { characterListFilters, sameFilter } from './characterFilters';

const JOBS = new Set([0, 100, 400, 410, 411, 412, 420]);

function character(patch: Partial<CharacterRecord>): CharacterRecord {
  return {
    id: 1,
    key: 'k',
    name: 'Shadeleaf',
    jobId: 412,
    level: 110,
    stats: { str: null, dex: 140, int: null, luk: 520 },
    color: null,
    lastUsedAt: 0,
    createdAt: 0,
    updatedAt: 0,
    ...patch,
  };
}

describe('character list filters', () => {
  it('fills gear filters with the class, gear any class can wear, level and stats', () => {
    expect(
      characterListFilters('weapon', character({}), { jobIds: JOBS, weaponTypes: ['claw'] }),
    ).toEqual({
      requiredLevel: { kind: 'range', max: 110 },
      requiredJob: { kind: 'enum', values: ['Thief', 'any'] },
      requiredDex: { kind: 'range', max: 140 },
      requiredLuk: { kind: 'range', max: 520 },
      cash: { kind: 'range', min: 0, max: 0 },
      equipType: { kind: 'enum', values: ['claw'] },
    });
  });

  it('matches quests on every class held so far and on quests open to all', () => {
    expect(
      characterListFilters('quest', character({ level: 34, jobId: 400 }), {
        jobIds: JOBS,
        weaponTypes: null,
      }),
    ).toEqual({
      requiredLevel: { kind: 'range', min: 25, max: 34 },
      requiredJobs: { kind: 'enum', values: ['0', '400', 'any'] },
    });
  });

  it('leaves class out when the dataset has no classes or no longer knows this one', () => {
    const noClasses = { jobIds: new Set<number>(), weaponTypes: null };
    expect(characterListFilters('skill', character({}), noClasses)).toEqual({});
    expect(
      characterListFilters('equip', character({ jobId: 9999 }), { ...noClasses, jobIds: JOBS }),
    ).not.toHaveProperty('requiredJob');
  });

  it('puts mobs within a few levels either side', () => {
    expect(
      characterListFilters('mob', character({ level: 3 }), { jobIds: JOBS, weaponTypes: null }),
    ).toEqual({ level: { kind: 'range', min: 1, max: 8 } });
  });

  it('compares enum filters regardless of order', () => {
    expect(
      sameFilter(
        { kind: 'enum', values: ['any', 'Thief'] },
        { kind: 'enum', values: ['Thief', 'any'] },
      ),
    ).toBe(true);
    expect(sameFilter({ kind: 'range', max: 109 }, { kind: 'range', max: 110 })).toBe(false);
  });
});
