import { describe, expect, it } from 'vitest';
import { ANY_CLASS, EQUIP_FILTER, QUEST_FILTER, applyFilters } from './filters';

describe('applyFilters — presence', () => {
  function runRepeatable(filter: { kind: 'range'; min?: number; max?: number }) {
    const where: string[] = [];
    const params: (string | number)[] = [];
    applyFilters(QUEST_FILTER, { repeatable: filter }, where, params);
    return { where, params };
  }

  it('maps {min:1,max:1} to IS NOT NULL', () => {
    const { where, params } = runRepeatable({ kind: 'range', min: 1, max: 1 });
    expect(where).toEqual(['repeat_wait IS NOT NULL']);
    expect(params).toEqual([]);
  });

  it('maps {min:0,max:0} to IS NULL', () => {
    const { where, params } = runRepeatable({ kind: 'range', min: 0, max: 0 });
    expect(where).toEqual(['repeat_wait IS NULL']);
    expect(params).toEqual([]);
  });

  it('drops range shapes that arent the boolean shim', () => {
    expect(runRepeatable({ kind: 'range', min: 1 }).where).toEqual([]);
    expect(runRepeatable({ kind: 'range', max: 0 }).where).toEqual([]);
    expect(runRepeatable({ kind: 'range', min: 0, max: 1 }).where).toEqual([]);
  });
});

describe('applyFilters — any class', () => {
  const run = (allow: typeof EQUIP_FILTER, key: string, values: string[]) => {
    const where: string[] = [];
    const params: (string | number)[] = [];
    applyFilters(allow, { [key]: { kind: 'enum', values } }, where, params);
    return { where, params };
  };

  it('keeps gear locked to the class only, by default', () => {
    expect(run(EQUIP_FILTER, 'requiredJob', ['Thief'])).toEqual({
      where: ['((required_job & ?) != 0)'],
      params: [8],
    });
  });

  it('adds gear every class can wear when asked', () => {
    expect(run(EQUIP_FILTER, 'requiredJob', ['Thief', ANY_CLASS])).toEqual({
      where: ['((required_job & ?) != 0 OR (required_job IS NULL OR required_job = 0))'],
      params: [8],
    });
  });

  it('matches quests for the listed jobs or for anyone', () => {
    const { where, params } = run(QUEST_FILTER, 'requiredJobs', ['400', '412', ANY_CLASS]);
    expect(where).toEqual([
      '(EXISTS (SELECT 1 FROM json_each(required_jobs_json) WHERE value IN (?, ?)) OR required_jobs_json IS NULL)',
    ]);
    expect(params).toEqual([400, 412]);
  });
});
