// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import { Sqlite } from '../sqlite';
import type { ColumnFilter } from '../types';
import { columnHistogram, countMatchingMany } from './facets';
import { listQuests } from './quests';

let sql: Sqlite;

beforeEach(async () => {
  sql = new Sqlite({ logTag: 'quest-progress-test' });
  await sql.open();
  sql.exec(`
    INSERT INTO quests (id, name, source_path, required_level) VALUES
      (1, 'First', 's', 10), (2, 'Second', 's', 20), (3, 'Third', 's', 30), (4, 'Loose', 's', 40);
    INSERT INTO quest_requirements (quest_id, kind, target_id, amount) VALUES
      (2, 'questPre', 1, 2), (3, 'questPre', 1, 2), (3, 'questPre', 2, 2), (4, 'questPre', 2, 1);
  `);
});

const context = { doneQuestIds: [1] };
const status = (...values: string[]): Record<string, ColumnFilter> => ({
  questStatus: { kind: 'enum', values },
});
const ids = (filters: Record<string, ColumnFilter>, ctx: typeof context | null = context) =>
  listQuests(sql, { filters, context: ctx ?? undefined, orderBy: 'id' }).rows.map((q) => q.id);

describe('quest progress filters', () => {
  it('splits quests into done, ready and needing earlier quests', () => {
    expect(ids(status('done'))).toEqual([1]);
    // Only finish-first requirements hold a quest back.
    expect(ids(status('ready'))).toEqual([2, 4]);
    expect(ids(status('locked'))).toEqual([3]);
    expect(ids(status('ready', 'locked'))).toEqual([2, 3, 4]);
  });

  it('filters by done or not done', () => {
    expect(ids({ done: { kind: 'range', min: 1, max: 1 } })).toEqual([1]);
    expect(ids({ done: { kind: 'range', min: 0, max: 0 } })).toEqual([2, 3, 4]);
    expect(ids({ ...status('ready'), done: { kind: 'range', min: 1, max: 1 } })).toEqual([]);
  });

  it('ignores both without a character', () => {
    expect(ids(status('done'), null)).toEqual([1, 2, 3, 4]);
    expect(ids({ done: { kind: 'range', min: 1, max: 1 } }, null)).toEqual([1, 2, 3, 4]);
  });

  it('counts and charts with the same rules', () => {
    expect(
      countMatchingMany(sql, 'quest', [status('done'), status('ready'), status('locked')], context),
    ).toEqual([1, 2, 1]);
    const histogram = columnHistogram(sql, 'quest', 'requiredLevel', 4, status('ready'), context);
    expect(histogram?.bins.reduce((a, b) => a + b, 0)).toBe(2);
  });
});
