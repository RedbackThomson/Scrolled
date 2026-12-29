import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type * as DbModule from '@/db';
import type * as UserDbModule from '@/db/user';
import type { SearchEntry } from '@/db';
import { useCommandPalette } from '@/stores/useCommandPalette';
import { appConfig } from '@/config';
import { getSettingsGroups } from '@/components/settings/settingsGroups';
import { Palette } from './Palette';

const searchEntries: SearchEntry[] = [
  { entity: 'quest', id: 1, name: 'Go to the Lighthouse', category: null },
  { entity: 'quest', id: 2, name: 'Characters of Old Harbour', category: null },
  { entity: 'quest', id: 3, name: 'Quests for the Brave', category: null },
  { entity: 'map', id: 4, name: 'Maps and Charts Room', category: null },
  { entity: 'item', id: 5, name: 'Skills Primer', category: null },
] as SearchEntry[];

// Providers the test doesn't exercise read empty lists from whatever they call.
const emptyClient = (overrides: Record<string, unknown>) =>
  new Proxy(overrides, {
    get: (target, key: string) => target[key] ?? (async () => []),
  });

vi.mock('@/db', async (importOriginal) => ({
  ...(await importOriginal<typeof DbModule>()),
  getDbClient: () =>
    emptyClient({
      listSearchEntries: async () => searchEntries,
      getEntitySummariesByIds: async () => [],
    }),
}));

vi.mock('@/db/user', async (importOriginal) => ({
  ...(await importOriginal<typeof UserDbModule>()),
  getUserDbClient: () => emptyClient({ getUserSetting: async () => null }),
}));

vi.mock('@/hooks/useFeatures', () => ({
  useFeatures: () => ({
    hasItems: true,
    hasEquips: true,
    hasMobs: true,
    hasNpcs: true,
    hasMaps: true,
    hasQuests: true,
    hasQuestChains: true,
    hasSkills: true,
    hasJobs: true,
    hasAny: true,
    ready: true,
    isFetching: false,
    isFirstRun: false,
    loadedFiles: new Set<string>(),
    counts: null,
  }),
}));

vi.mock('@scrolled/identity-core/react', () => ({
  useCurrentUser: () => ({ isAuthenticated: false }),
  useIdentity: () => ({ logout: vi.fn() }),
}));

function Location() {
  return <output data-testid="path">{useLocation().pathname + useLocation().hash}</output>;
}

function renderPalette() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/start']}>
        <Palette />
        <Location />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  act(() => useCommandPalette.getState().setOpen(true));
}

async function type(query: string) {
  const input = screen.getByRole('combobox');
  await userEvent.clear(input);
  await userEvent.type(input, query);
  // Search hits arrive once the index is built; wait for them before judging order.
  await waitFor(() => expect(screen.queryAllByRole('option').length).toBeGreaterThan(0));
}

function selectedLabel() {
  const selected = screen.getAllByRole('option').find((o) => o.dataset.selected === 'true');
  return selected?.textContent ?? null;
}

async function waitForResult(text: string) {
  await waitFor(() =>
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toContain(text),
  );
}

const PAGES: [string, string][] = [
  ['Home', '/'],
  ['Items', '/items'],
  ['Equips', '/equips'],
  ['Mobs', '/mobs'],
  ['NPCs', '/npcs'],
  ['Maps', '/maps'],
  ['Quests', '/quests'],
  ['Quest Chains', '/quest-chains'],
  ['Skills', '/skills'],
  ['Collections', '/collections'],
  ['Characters', '/characters'],
  ['Saved searches', '/saved-searches'],
  ['Settings', '/settings'],
  ...getSettingsGroups().map((g): [string, string] => [
    `Settings → ${g.label}`,
    `/settings/${g.id}`,
  ]),
  ['Settings → Appearance', '/settings/look#appearance'],
  ['Settings → Customization', '/settings/look#customization'],
  [
    appConfig.features.enableUserImport ? 'Settings → Import & Export' : 'Settings → Backup',
    '/settings/library#import-export',
  ],
  ['Settings → Developer', '/settings/developer'],
  ...(appConfig.features.accountMenu ? [['Sign in', '/sign-in'] as [string, string]] : []),
];

describe('Palette navigation', () => {
  beforeEach(() => {
    act(() => useCommandPalette.getState().setOpen(false));
  });

  it.each(PAGES)('"go to %s" selects that page first and Enter opens it', async (label, path) => {
    renderPalette();
    await type(`go to ${label.toLowerCase()}`);
    expect(selectedLabel()).toBe(label);
    await userEvent.keyboard('{Enter}');
    expect(screen.getByTestId('path').textContent).toBe(path);
  });

  it.each([
    ['go to char', 'Characters'],
    ['go to quest', 'Quests'],
    ['go to quest c', 'Quest Chains'],
    ['go to appear', 'Settings → Appearance'],
    ['go to sett', 'Settings'],
  ])('"%s" is enough to pick %s', async (query, label) => {
    renderPalette();
    await type(query);
    expect(selectedLabel()).toBe(label);
  });

  it('puts the page above a search hit that also matches', async () => {
    renderPalette();
    await type('go to characters');
    const options = screen.getAllByRole('option').map((o) => o.textContent);
    expect(options[0]).toBe('Characters');
  });

  it('typing a page name on its own opens that page, with search hits right after', async () => {
    renderPalette();
    await type('quests');
    await waitForResult('Quests for the Brave');
    const options = screen.getAllByRole('option').map((o) => o.textContent);
    expect(options.slice(0, 2)).toEqual(['Quests', 'Quests for the Brave']);
  });

  it.each([
    ['go to the lighthouse', 'Go to the Lighthouse'],
    ['characters of', 'Characters of Old Harbour'],
    ['quest', 'Quests for the Brave'],
    ['map', 'Maps and Charts Room'],
    ['skill', 'Skills Primer'],
  ])('an ordinary search for "%s" still selects the hit first', async (query, hit) => {
    renderPalette();
    await type(query);
    await waitForResult(hit);
    expect(selectedLabel()).toBe(hit);
  });

  it('lists ambiguous "go to" matches below search results', async () => {
    renderPalette();
    await type('go to s');
    const goTo = screen.getByRole('group', { name: 'Go to' });
    expect(within(goTo).getByRole('option', { name: 'Skills' })).toBeTruthy();
    expect(within(goTo).getByRole('option', { name: 'Settings' })).toBeTruthy();
  });

  it('arrow keys still move past the named page', async () => {
    renderPalette();
    await type('quests');
    await waitForResult('Quests for the Brave');
    await userEvent.keyboard('{ArrowDown}');
    expect(selectedLabel()).toBe('Quests for the Brave');
  });
});
