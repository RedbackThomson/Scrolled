import { useCallback, useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Undo2 } from 'lucide-react';
import { getDbClient } from '@/db';
import type { QuestStartBlocker } from '@scrolled/game-db/db/types';
import { getUserDbClient, type CharacterRecord } from '@/db/user';
import { showToast } from '@/stores/toasts';
import { useActiveCharacter } from './useCharacters';
import { useJobsMap } from './useJobs';
import { questDateNow } from '@/lib/questTiming';

const ROOT = ['user', 'character-quests'] as const;
const EMPTY: ReadonlySet<number> = new Set();

export function useDoneQuestIds(character: CharacterRecord | null): ReadonlySet<number> {
  const db = useMemo(() => getUserDbClient(), []);
  const q = useQuery({
    queryKey: [...ROOT, character?.id ?? null],
    queryFn: () => db.listDoneQuestIds(character!.id),
    enabled: character != null,
    staleTime: Infinity,
  });
  return useMemo(() => (q.data ? new Set(q.data) : EMPTY), [q.data]);
}

export function useDoneQuestCounts(): Record<number, number> {
  const db = useMemo(() => getUserDbClient(), []);
  return (
    useQuery({
      queryKey: [...ROOT, 'counts'],
      queryFn: () => db.countDoneQuests(),
      staleTime: Infinity,
    }).data ?? {}
  );
}

export interface QuestTicks {
  character: CharacterRecord | null;
  done: ReadonlySet<number>;
  /**
   * Tick or untick a quest for the active character. Ticking also ticks every
   * quest that has to be finished before it. Either way a toast offers Undo
   * for exactly what changed.
   */
  toggle: (questId: number, questName: string) => void;
}

export function useQuestTicks(): QuestTicks {
  const { character } = useActiveCharacter();
  const done = useDoneQuestIds(character);
  const userDb = useMemo(() => getUserDbClient(), []);
  const gameDb = useMemo(() => getDbClient(), []);
  const qc = useQueryClient();
  const refresh = useCallback(() => qc.invalidateQueries({ queryKey: ROOT }), [qc]);

  const unmark = useMutation({
    mutationFn: ({ characterId, ids }: { characterId: number; ids: number[] }) =>
      userDb.unmarkQuests(characterId, ids),
    onSettled: refresh,
  });

  const mark = useMutation({
    mutationFn: async ({ characterId, questId }: { characterId: number; questId: number }) => {
      const earlier = await gameDb.getQuestPrerequisiteClosure(questId);
      return userDb.markQuestsDone(characterId, [
        questId,
        ...earlier.filter((id) => !done.has(id)),
      ]);
    },
    onSettled: refresh,
  });

  const toggle = useCallback(
    (questId: number, questName: string) => {
      if (!character) return;
      const characterId = character.id;
      if (done.has(questId)) {
        unmark.mutate(
          { characterId, ids: [questId] },
          {
            // A Done or Status filter can drop the quest from view, so Undo can't rely on its row.
            onSuccess: () =>
              showToast({
                icon: Undo2,
                message: `Marked ${questName} not done`,
                action: {
                  label: 'Undo',
                  run: () => void userDb.markQuestsDone(characterId, [questId]).then(refresh),
                },
              }),
          },
        );
        return;
      }
      mark.mutate(
        { characterId, questId },
        {
          onSuccess: (added) => {
            if (added.length === 0) return;
            const earlier = added.length - 1;
            showToast({
              icon: Check,
              message:
                earlier > 0
                  ? `Marked ${questName} done, plus ${earlier.toLocaleString()} earlier ${earlier === 1 ? 'quest' : 'quests'}`
                  : `Marked ${questName} done`,
              // Straight to the DB: the page that ticked may be gone by the time Undo is pressed.
              action: {
                label: 'Undo',
                run: () => void userDb.unmarkQuests(characterId, added).then(refresh),
              },
            });
          },
        },
      );
    },
    [character, done, mark, unmark, userDb, refresh],
  );

  return { character, done, toggle };
}

/** The active character's quest state, as the startable-quest queries take it. */
function useCharacterQuestState() {
  const { character } = useActiveCharacter();
  const done = useDoneQuestIds(character);
  const jobs = useJobsMap();
  const jobId = character?.jobId != null && jobs.has(character.jobId) ? character.jobId : null;
  const doneIds = useMemo(() => [...done].sort((a, b) => a - b), [done]);
  return { character, jobId, doneIds };
}

/**
 * Which of these quests the active character can start now, by the same rules
 * as the home page's suggestions. Empty without a character.
 */
export function useStartableQuestIds(questIds: readonly number[]): ReadonlySet<number> {
  const { character, jobId, doneIds } = useCharacterQuestState();
  const gameDb = useMemo(() => getDbClient(), []);
  const q = useQuery({
    queryKey: ['db', 'startable-quests', character?.level ?? null, jobId, doneIds, questIds],
    queryFn: () =>
      gameDb.getStartableQuestIds({
        level: character!.level,
        jobId,
        doneIds,
        now: questDateNow(),
        questIds,
      }),
    enabled: character != null && questIds.length > 0,
    placeholderData: (prev) => prev,
  });
  return useMemo(() => new Set(q.data ?? []), [q.data]);
}

/** Why the active character can't start a quest yet, or null when nothing blocks it. */
export function useQuestStartBlocker(questId: number | null): QuestStartBlocker | null {
  const { character, jobId, doneIds } = useCharacterQuestState();
  const gameDb = useMemo(() => getDbClient(), []);
  const q = useQuery({
    queryKey: ['db', 'quest-start-blocker', character?.level ?? null, jobId, doneIds, questId],
    queryFn: () =>
      gameDb.getQuestStartBlockers({
        level: character!.level,
        jobId,
        doneIds,
        now: questDateNow(),
        questIds: [questId!],
      }),
    enabled: character != null && questId != null,
  });
  return q.data?.[0] ?? null;
}
