import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type * as DbModule from '@/db';
import { ListFilterContext } from './listFilterContext';
import { useMatchCounts } from './useFacetQueries';

const countMatchingMany = vi.hoisted(() =>
  vi.fn(async (_s: string, sets: unknown[]) => sets.map(() => 1)),
);

vi.mock('@/db', async (importOriginal) => ({
  ...(await importOriginal<typeof DbModule>()),
  getDbClient: () => ({ countMatchingMany }),
}));

const sets = [{ done: { kind: 'range', min: 0, max: 0 } }] as const;

function wrapper(doneQuestIds: number[]) {
  const qc = new QueryClient();
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>
      <ListFilterContext.Provider value={{ doneQuestIds }}>{children}</ListFilterContext.Provider>
    </QueryClientProvider>
  );
}

describe('useMatchCounts', () => {
  it("sends the list's filter context, so counts follow the active character", async () => {
    const { result } = renderHook(() => useMatchCounts('quest', sets), {
      wrapper: wrapper([4, 9]),
    });
    await waitFor(() => expect(result.current.data).toEqual([1]));
    expect(countMatchingMany).toHaveBeenCalledWith('quest', sets, { doneQuestIds: [4, 9] });
  });
});
