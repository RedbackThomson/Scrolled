// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import { Sqlite } from '../sqlite';
import {
  getQuestPrerequisiteClosure,
  getQuestPrerequisitesMany,
  replaceQuestRelations,
} from './quests';
import type { QuestRequirementRecord } from '../types';

const pre = (
  questId: number,
  targetId: number,
  amount: number | null = 2,
): QuestRequirementRecord => ({
  questId,
  kind: 'questPre',
  targetId,
  amount,
});

describe('quest prerequisites', () => {
  let sql: Sqlite;
  beforeEach(async () => {
    sql = new Sqlite({ logTag: 'quest-pre-test' });
    await sql.open();
    // 4 needs 3 and 2; 3 needs 1; 5 forbids 4 having started; 6 loops with 7.
    replaceQuestRelations(sql, {
      requirements: [
        pre(4, 3),
        pre(4, 2),
        pre(3, 1),
        pre(5, 4, 0),
        pre(6, 7),
        pre(7, 6),
        { questId: 4, kind: 'level', targetId: null, amount: 30 },
      ],
      rewards: [],
    });
  });

  it('walks every quest that has to be finished first', () => {
    expect(getQuestPrerequisiteClosure(sql, 4)).toEqual([1, 2, 3]);
    expect(getQuestPrerequisiteClosure(sql, 1)).toEqual([]);
  });

  it('ignores requirements that a quest is unstarted or under way', () => {
    expect(getQuestPrerequisiteClosure(sql, 5)).toEqual([]);
  });

  it('stops on a loop without returning the quest itself', () => {
    expect(getQuestPrerequisiteClosure(sql, 6)).toEqual([7]);
  });

  it('lists direct prerequisites for many quests at once', () => {
    const got = getQuestPrerequisitesMany(sql, [4, 3, 1]);
    expect(got[4]!.sort()).toEqual([2, 3]);
    expect(got[3]).toEqual([1]);
    expect(got[1]).toBeUndefined();
  });
});
