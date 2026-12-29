import { describe, expect, it } from 'vitest';
import { clearlyMeant, isLooseMatch, type MatchableCommand } from './commandMatch';

const one = (query: string, phrases: string[]) =>
  clearlyMeant(query, [{ id: 'it', phrases }]).join() === 'it';

describe('clearlyMeant, one command', () => {
  const levelUp = ['level up shadeleaf', 'lvl up shadeleaf'];

  it('lifts a command only when the text can only mean it', () => {
    expect(one('level u', levelUp)).toBe(true);
    expect(one('lvl up', levelUp)).toBe(true);
    expect(one('Add char', ['add character'])).toBe(true);
    expect(one('pebble', ['switch to pebble', 'pebble'])).toBe(true);
  });

  it('leaves ordinary searches on top', () => {
    expect(one('level', levelUp)).toBe(false);
    expect(one('add', ['add character'])).toBe(false);
    expect(one('peb', ['switch to pebble', 'pebble'])).toBe(false);
    expect(one('easy level', levelUp)).toBe(false);
  });
});

const page = (id: string, label: string, aliases: string[] = []): MatchableCommand => ({
  id,
  phrases: [label, ...[label, ...aliases].map((n) => `go to ${n}`)],
});

const pages: MatchableCommand[] = [
  page('quests', 'Quests', ['Quest']),
  page('chains', 'Quest Chains', ['Quest Chain']),
  page('skills', 'Skills', ['Skill']),
  page('settings', 'Settings'),
  page('appearance', 'Settings → Appearance', ['settings appearance', 'appearance']),
  page('account', 'Account'),
  page('settings-account', 'Settings → Account', ['settings account', 'account']),
];

describe('clearlyMeant, a set of pages', () => {
  it.each([
    ['go to quests', 'quests'],
    ['Go To  Quests ', 'quests'],
    ['go to quest', 'quests'],
    ['go to q', 'quests'],
    ['go to quest c', 'chains'],
    ['go to sk', 'skills'],
    ['go to sett', 'settings'],
    ['go to appear', 'appearance'],
    ['go to settings appearance', 'appearance'],
    ['go to account', 'account'],
    ['quests', 'quests'],
    ['QUEST CHAINS', 'chains'],
  ])('%j means %s', (query, id) => {
    expect(clearlyMeant(query, pages)).toEqual([id]);
  });

  it.each([
    '',
    'go',
    'go t',
    'go to',
    'go to ',
    'go to s',
    'go to the lighthouse',
    'quest',
    'que',
    'skill',
    'appearance',
    'settings appearance',
  ])('%j means none of them', (query) => {
    expect(clearlyMeant(query, pages)).toEqual([]);
  });
});

describe('clearlyMeant, a group of one kind', () => {
  const switchTo = (name: string): MatchableCommand => ({
    id: name,
    kind: 'switch',
    phrases: [`switch to ${name}`, name],
  });
  const commands = [
    switchTo('pebble'),
    switchTo('shadeleaf'),
    switchTo('pepper'),
    { id: 'add', phrases: ['add character'] },
  ];

  it('lifts every match, in the order given', () => {
    expect(clearlyMeant('switch to', commands)).toEqual(['pebble', 'shadeleaf', 'pepper']);
    expect(clearlyMeant('switch to pe', commands)).toEqual(['pebble', 'pepper']);
    expect(clearlyMeant('switch to sha', commands)).toEqual(['shadeleaf']);
  });

  it('falls back to picking one when the matches are of different kinds', () => {
    const mixed = [...commands, { id: 'switch-theme', phrases: ['switch to dark theme'] }];
    expect(clearlyMeant('switch to', mixed)).toEqual([]);
    expect(clearlyMeant('switch to d', mixed)).toEqual(['switch-theme']);
  });
});

describe('isLooseMatch', () => {
  it('matches on every word, plurals included in the haystack', () => {
    expect(isLooseMatch('characters', 'add character characters new')).toBe(true);
    expect(isLooseMatch('switch peb', 'switch to pebble character characters')).toBe(true);
    expect(isLooseMatch('level', 'switch to pebble character characters')).toBe(false);
  });
});
