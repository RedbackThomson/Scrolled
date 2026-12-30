import { describe, expect, it, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { CharacterRecord } from '@/db/user';
import { useToasts } from '@/stores/toasts';
import { LevelStepper } from './LevelStepper';

const mutateAsync = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/useCharacters', () => ({
  useCharacterActions: () => ({ update: { mutateAsync } }),
}));

const character = { id: 1, name: 'Tester', level: 34, jobId: null } as CharacterRecord;
const status = () => screen.getByRole('status');

describe('LevelStepper', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mutateAsync.mockReset();
    useToasts.setState({ toasts: [] });
  });

  it('ticks once after quick clicks, only when the last save has landed', async () => {
    const resolvers: (() => void)[] = [];
    mutateAsync.mockImplementation(() => new Promise<void>((r) => resolvers.push(r)));
    render(<LevelStepper character={character} />);
    const up = screen.getByRole('button', { name: /^Increase/ });

    fireEvent.click(up);
    fireEvent.click(up);
    fireEvent.click(up);
    expect(status()).toHaveTextContent('');

    await act(async () => resolvers.slice(0, 2).forEach((r) => r()));
    await act(async () => vi.advanceTimersByTime(400));
    expect(status()).toHaveTextContent('');

    await act(async () => resolvers[2]!());
    await act(async () => vi.advanceTimersByTime(400));
    expect(status()).toHaveTextContent('Level saved');

    await act(async () => vi.advanceTimersByTime(2000));
    expect(status()).toHaveTextContent('');
  });

  it('says so in words when the save fails', async () => {
    mutateAsync.mockRejectedValue(new Error('disk full'));
    render(<LevelStepper character={character} />);
    fireEvent.click(screen.getByRole('button', { name: /^Increase/ }));
    await act(async () => {});
    expect(useToasts.getState().toasts.map((t) => t.message)).toEqual([
      "Couldn't save Tester's level. Try again.",
    ]);
    expect(status()).toHaveTextContent('');
  });
});
