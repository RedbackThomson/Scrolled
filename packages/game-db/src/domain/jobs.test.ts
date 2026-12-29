import { describe, expect, it } from 'vitest';
import {
  branchOf,
  equipClassOfJob,
  firstJobOf,
  isSameBranch,
  isUnbranched,
  jobLineage,
} from './jobs';

describe('job lineage', () => {
  it('walks every earlier class, beginner first', () => {
    expect(jobLineage(412)).toEqual([0, 400, 410, 411, 412]);
    expect(jobLineage(410)).toEqual([0, 400, 410]);
    expect(jobLineage(400)).toEqual([0, 400]);
    expect(jobLineage(0)).toEqual([0]);
    expect(jobLineage(232)).toEqual([0, 200, 230, 231, 232]);
  });

  it('follows the same rule in later class families', () => {
    expect(jobLineage(2112)).toEqual([2000, 2100, 2110, 2111, 2112]);
    expect(jobLineage(1000)).toEqual([1000]);
  });

  it('names the first job, branch and equip class', () => {
    expect(firstJobOf(412)).toBe(400);
    expect(branchOf(412)).toBe(410);
    expect(isUnbranched(400)).toBe(true);
    expect(isUnbranched(410)).toBe(false);
    expect(isSameBranch(410, 412)).toBe(true);
    expect(isSameBranch(410, 420)).toBe(false);
    expect(equipClassOfJob(412)).toBe('Thief');
    expect(equipClassOfJob(232)).toBe('Magician');
    expect(equipClassOfJob(0)).toBe('Beginner');
    expect(equipClassOfJob(2112)).toBe('Warrior');
  });
});
