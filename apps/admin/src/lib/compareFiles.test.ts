import { describe, expect, it } from 'vitest';
import { emptyRulesFile, type ContentRule, type RulesFile } from '@scrolled/game-db/db/content';
import { combineExceptions, compareFiles } from '@/lib/compareFiles';

const rule = (over: Partial<ContentRule> = {}): ContentRule => ({
  id: 'r1',
  name: 'Ended quests',
  enabled: false,
  action: 'hide',
  type: 'quest',
  match: 'all',
  conditions: [{ field: 'ends', op: 'before', value: '2026-01-01' }],
  ...over,
});

const file = (over: Partial<RulesFile>): RulesFile => ({ ...emptyRulesFile(), ...over });

describe('compareFiles', () => {
  it('collects their exceptions without asking about each one', () => {
    const mine = file({ choices: [{ type: 'quest', id: 1, name: 'A', decision: 'hide' }] });
    const theirs = file({
      choices: [
        { type: 'quest', id: 2, name: 'B', decision: 'keep' },
        { type: 'quest', id: 1, name: 'A', decision: 'hide' },
      ],
    });
    const cmp = compareFiles(mine, theirs);
    expect(cmp.items).toHaveLength(0);
    expect(cmp.exceptions.map((c) => c.id)).toEqual([2]);
    const merged = combineExceptions(mine, cmp.exceptions);
    expect(merged.choices.map((c) => `${c.id}:${c.decision}`)).toEqual(['1:hide', '2:keep']);
    expect(combineExceptions(merged, cmp.exceptions).choices).toHaveLength(2);
  });

  it('keeps your note when you take their choice, unless you pick theirs', () => {
    const mine = file({
      choices: [{ type: 'mob', id: 5, name: 'M', decision: 'keep', note: 'mine' }],
    });
    const theirs = file({
      choices: [{ type: 'mob', id: 5, name: 'M', decision: 'hide', note: 'theirs' }],
    });
    const [item] = compareFiles(mine, theirs).items;
    expect(item!.noteConflict).toEqual({ mine: 'mine', theirs: 'theirs' });
    expect(item!.apply(mine).choices).toEqual([
      { type: 'mob', id: 5, name: 'M', decision: 'hide', note: 'mine' },
    ]);
    expect(item!.apply(mine, true).choices[0]!.note).toBe('theirs');
  });

  it('offers rules that differ and keeps which matches you have seen', () => {
    const mine = file({ rules: [rule({ seen: [1, 2] })] });
    const theirs = file({ rules: [rule({ enabled: true, name: 'Renamed' }), rule({ id: 'r2' })] });
    const cmp = compareFiles(mine, theirs);
    expect(cmp.items.map((i) => i.key)).toEqual(['rule:r1', 'rule:r2']);
    const after = cmp.items[0]!.apply(mine);
    expect(after.rules[0]).toMatchObject({ enabled: true, seen: [1, 2] });
    expect(cmp.items[1]!.apply(after).rules).toHaveLength(2);
  });

  it('ignores a rule that differs only in name, note or seen', () => {
    const mine = file({ rules: [rule({ seen: [1] })] });
    const theirs = file({ rules: [rule({ name: 'Other name', note: 'x' })] });
    expect(compareFiles(mine, theirs).items).toHaveLength(0);
  });

  it('matches corrections by what they change, not by id', () => {
    const mine = file({
      corrections: [
        {
          id: 'a',
          kind: 'value',
          type: 'mob',
          entity: { id: 1, name: 'M' },
          field: 'level',
          from: 5,
          to: 6,
        },
      ],
    });
    const theirs = file({
      corrections: [
        {
          id: 'b',
          kind: 'value',
          type: 'mob',
          entity: { id: 1, name: 'M' },
          field: 'level',
          from: 5,
          to: 7,
        },
        {
          id: 'c',
          kind: 'link',
          link: 'mobDrop',
          op: 'add',
          from: { id: 1, name: 'M' },
          to: { id: 9, name: 'I' },
        },
      ],
    });
    const cmp = compareFiles(mine, theirs);
    expect(cmp.items).toHaveLength(2);
    const after = cmp.items[0]!.apply(mine);
    expect(after.corrections).toEqual([{ ...theirs.corrections[0], id: 'a' }]);
  });
});
