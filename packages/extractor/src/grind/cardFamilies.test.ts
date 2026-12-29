// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { cardKills } from './cardFamilies';

const carded = new Set([100, 200, 300]);

describe('cardKills', () => {
  it('counts an ordinary mob as itself', () => {
    expect(cardKills(100, undefined, carded)).toEqual([100]);
    expect(cardKills(100, { mbookId: null, revive: [] }, carded)).toEqual([100]);
  });

  it('counts a form with an mbookID as the carded mob', () => {
    expect(cardKills(101, { mbookId: 100, revive: [] }, carded)).toEqual([100]);
  });

  it('counts an uncarded shell only as what it releases, once per entry', () => {
    expect(cardKills(900, { mbookId: null, revive: [200, 200, 200] }, carded)).toEqual([
      200, 200, 200,
    ]);
  });

  it('counts a carded mob that releases another as both', () => {
    expect(cardKills(100, { mbookId: null, revive: [300] }, carded)).toEqual([100, 300]);
  });

  it('ignores released mobs that have no card', () => {
    expect(cardKills(100, { mbookId: null, revive: [555] }, carded)).toEqual([100]);
  });
});
