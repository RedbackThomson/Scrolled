import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type * as DbModule from '@/db';
import type { CharacterRecord } from '@/db/user';
import type { TrainingSuggestions } from '@/db';
import { TrainingPanel } from './TrainingPanel';

const suggestions: TrainingSuggestions = {
  minLevel: 136,
  maxLevel: 146,
  grind: true,
  spots: [
    {
      map: { id: 211060300, name: 'Under the Castle Walls 3' },
      mobs: [
        {
          id: 8210002,
          name: 'Blood Reindeer',
          level: 141,
          hp: 7_750_000,
          exp: 50_800,
          percentile: 27,
          spawns: 6,
          killsPerMin: 9.5,
        },
      ],
    },
  ],
};

vi.mock('@/db', async (importOriginal) => ({
  ...(await importOriginal<typeof DbModule>()),
  getDbClient: () => ({
    getTrainingSuggestions: async () => suggestions,
    getMobIcon: async () => null,
    getActiveServerProfile: async () => null,
  }),
}));

vi.mock('@/hooks/useServerProfile', () => ({
  useServerProfile: () => ({
    profile: { systems: { expLevelsAbove: 5 } },
    spawnRate: 'linear',
    expRate: 3.2,
    applyExp: (exp: number | null) => (exp === null ? null : Math.round(exp * 3.2)),
  }),
}));

const character = { id: 1, name: 'Tester', level: 141, jobId: null } as CharacterRecord;

function renderPanel() {
  return render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient()}>
        <TrainingPanel character={character} />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('TrainingPanel', () => {
  it('leads with the mob and shows the EXP for one kill at the server rate', async () => {
    renderPanel();
    expect(await screen.findByText('Blood Reindeer')).toBeInTheDocument();
    expect(screen.getByText('Lvl 141')).toBeInTheDocument();
    expect(screen.getByText('Under the Castle Walls 3')).toBeInTheDocument();
    expect(screen.getByText((162_560).toLocaleString())).toBeInTheDocument();
    expect(screen.getByText('EXP')).toBeInTheDocument();
  });

  it('opens the mob and map details by keyboard and by tap', async () => {
    const user = userEvent.setup();
    renderPanel();
    const button = await screen.findByRole('button', { name: 'Details for Blood Reindeer' });

    button.focus();
    expect(
      await screen.findByText(
        'Blood Reindeer gives more EXP for its HP than 27% of mobs near Lvl 141.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Kills per minute (estimate)')).toBeInTheDocument();
    expect(screen.getByText('EXP per kill (×3.2)')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('tooltip')).not.toBeInTheDocument());

    await user.click(button);
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Spawn points');
    await user.click(document.body);
    await waitFor(() => expect(screen.queryByRole('tooltip')).not.toBeInTheDocument());
  });
});
