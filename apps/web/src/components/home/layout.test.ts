import { describe, expect, it } from 'vitest';
import { DEFAULT_HOME_LAYOUT, homeLayoutSchema, reconcileLayout } from './layout';

describe('home layout', () => {
  it('puts the character and areas right after Continue by default', () => {
    expect(DEFAULT_HOME_LAYOUT.map((e) => e.id).slice(0, 3)).toEqual([
      'continue',
      'character',
      'areas',
    ]);
  });

  it('keeps a saved layout from before characters, renaming regions in place', () => {
    const saved = homeLayoutSchema.parse({
      entries: [
        { id: 'browse', visible: true },
        { id: 'continue', visible: true },
        { id: 'pinned-collections', visible: false },
        { id: 'pinned-searches', visible: true },
        { id: 'regions', visible: false },
        { id: 'library', visible: true },
      ],
    });
    expect(reconcileLayout(saved)).toEqual([
      { id: 'browse', visible: true },
      { id: 'continue', visible: true },
      { id: 'character', visible: true },
      { id: 'pinned-collections', visible: false },
      { id: 'pinned-searches', visible: true },
      { id: 'areas', visible: false },
      { id: 'library', visible: true },
    ]);
  });

  it('drops sections that no longer exist and duplicates', () => {
    const saved = homeLayoutSchema.parse({
      entries: [
        { id: 'gone', visible: true },
        { id: 'library', visible: false },
        { id: 'library', visible: true },
      ],
    });
    const ids = reconcileLayout(saved).map((e) => e.id);
    expect(ids).not.toContain('gone');
    expect(ids.filter((id) => id === 'library')).toHaveLength(1);
    expect(reconcileLayout(saved).find((e) => e.id === 'library')!.visible).toBe(false);
  });
});
