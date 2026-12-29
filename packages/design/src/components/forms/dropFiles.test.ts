import { describe, expect, it } from 'vitest';
import { checkDroppedFiles } from './dropFiles';

const rules = {
  extensions: ['.scrolled-dataset'],
  multiple: false,
  kind: 'a .scrolled-dataset file',
};
const file = (name: string) => new File(['x'], name);

describe('checkDroppedFiles', () => {
  it('accepts one file with a matching ending, in any case', () => {
    const r = checkDroppedFiles([file('Local.Scrolled-Dataset')], 0, rules);
    expect(r.ok).toBe(true);
  });

  it('says what to use instead of a wrong file, a folder, several files or nothing', () => {
    expect(checkDroppedFiles([file('notes.txt')], 0, rules)).toEqual({
      ok: false,
      reason: '“notes.txt” can’t be opened here. Use a .scrolled-dataset file.',
    });
    expect(checkDroppedFiles([file('a')], 1, rules)).toEqual({
      ok: false,
      reason: 'That’s a folder. Drop a .scrolled-dataset file instead.',
    });
    expect(
      checkDroppedFiles([file('a.scrolled-dataset'), file('b.scrolled-dataset')], 0, rules),
    ).toEqual({
      ok: false,
      reason: 'That’s 2 files. Drop just a .scrolled-dataset file.',
    });
    expect(checkDroppedFiles([], 0, rules).ok).toBe(false);
  });

  it('allows several files when asked and any file when no endings are given', () => {
    const r = checkDroppedFiles([file('a.x'), file('b.y')], 0, {
      ...rules,
      extensions: [],
      multiple: true,
    });
    expect(r.ok && r.files.length).toBe(2);
  });
});
