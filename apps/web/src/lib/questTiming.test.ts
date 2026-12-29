import { describe, expect, it } from 'vitest';
import { formatQuestDate, formatRepeatWait } from './questTiming';

describe('formatRepeatWait', () => {
  it('describes a cooldown', () => {
    expect(formatRepeatWait(86400)).toBe('every 1 day');
  });

  it('says there is no wait for a zero interval', () => {
    expect(formatRepeatWait(0)).toBe('no wait');
  });
});

describe('formatQuestDate', () => {
  it('keeps the wall-clock date and time', () => {
    const out = formatQuestDate('2009-01-01T13:30');
    expect(out).toContain('2009');
    expect(out).toMatch(/1:30|13:30/);
  });

  it('returns anything unrecognised unchanged', () => {
    expect(formatQuestDate('soon')).toBe('soon');
  });
});
