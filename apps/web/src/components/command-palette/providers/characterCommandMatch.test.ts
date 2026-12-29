import { describe, expect, it } from 'vitest';
import { isClearMatch, isLooseMatch } from './characterCommandMatch';

describe('character command matching', () => {
  const levelUp = ['level up shadeleaf', 'lvl up shadeleaf'];

  it('lifts a command only when the text can only mean it', () => {
    expect(isClearMatch('level u', levelUp)).toBe(true);
    expect(isClearMatch('lvl up', levelUp)).toBe(true);
    expect(isClearMatch('Add char', ['add character'])).toBe(true);
    expect(isClearMatch('pebble', ['switch to pebble', 'pebble'])).toBe(true);
  });

  it('leaves ordinary searches on top', () => {
    expect(isClearMatch('level', levelUp)).toBe(false);
    expect(isClearMatch('add', ['add character'])).toBe(false);
    expect(isClearMatch('peb', ['switch to pebble', 'pebble'])).toBe(false);
    expect(isClearMatch('easy level', levelUp)).toBe(false);
  });

  it('matches loosely on every word, plurals included in the haystack', () => {
    expect(isLooseMatch('characters', 'add character characters new')).toBe(true);
    expect(isLooseMatch('switch peb', 'switch to pebble character characters')).toBe(true);
    expect(isLooseMatch('level', 'switch to pebble character characters')).toBe(false);
  });
});
