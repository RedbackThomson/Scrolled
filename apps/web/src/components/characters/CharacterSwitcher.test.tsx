import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type * as DbModule from '@/db';
import type * as UserDbModule from '@/db/user';
import type { CharacterRecord } from '@/db/user';
import { useCharacterEditor } from '@/stores/characterEditor';
import { CharacterSwitcher } from './CharacterSwitcher';

const character = (id: number, name: string, jobId: number, level: number): CharacterRecord => ({
  id,
  key: `k${id}`,
  name,
  jobId,
  level,
  stats: { str: null, dex: null, int: null, luk: null },
  color: null,
  lastUsedAt: 10 - id,
  createdAt: 0,
  updatedAt: 0,
});

const userDb = vi.hoisted(() => ({ touchCharacter: vi.fn(async () => ({})) }));

vi.mock('@/db', async (importOriginal) => ({
  ...(await importOriginal<typeof DbModule>()),
  getDbClient: () => ({
    listJobs: async () => [
      { id: 412, name: 'Night Lord', baseJobId: 400 },
      { id: 400, name: 'Thief', baseJobId: 400 },
    ],
  }),
}));

vi.mock('@/db/user', async (importOriginal) => ({
  ...(await importOriginal<typeof UserDbModule>()),
  getUserDbClient: () => ({
    listCharacters: async () => [
      character(1, 'Shadeleaf', 412, 110),
      character(2, 'Pebble', 400, 34),
    ],
    touchCharacter: userDb.touchCharacter,
    getUserSetting: async () => null,
    setUserSetting: async (key: string, value: string) => ({ key, value, updatedAt: 0 }),
  }),
}));

function renderSwitcher() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <CharacterSwitcher />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('character switcher', () => {
  it('names the level once per character and offers no level control', async () => {
    renderSwitcher();
    await userEvent.click(await screen.findByRole('button', { name: /Switch character/ }));
    expect(await screen.findByText('Night Lord · Level 110')).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: /level/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /increase/i })).toBeNull();
  });

  it('edits a character from its own button without switching to it', async () => {
    renderSwitcher();
    await userEvent.click(await screen.findByRole('button', { name: /Switch character/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Pebble' }));
    expect(useCharacterEditor.getState().editing?.name).toBe('Pebble');
    expect(userDb.touchCharacter).not.toHaveBeenCalled();
  });
});
