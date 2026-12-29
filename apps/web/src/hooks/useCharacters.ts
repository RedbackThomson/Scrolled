import { useCallback, useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import {
  getUserDbClient,
  type CharacterRecord,
  type CreateCharacterInput,
  type UpdateCharacterPatch,
} from '@/db/user';
import { useUserSetting } from './useUserSetting';

export const CHARACTERS_KEY = ['user', 'characters'] as const;

/** Set when the player chose to browse without a character; cleared by picking one. */
const BROWSE_WITHOUT_KEY = 'characters.browseWithout';
const browseWithoutSchema = z.boolean();

export function useCharacters() {
  const db = useMemo(() => getUserDbClient(), []);
  return useQuery({
    queryKey: CHARACTERS_KEY,
    queryFn: () => db.listCharacters(),
    staleTime: Infinity,
  });
}

/**
 * The character pages personalise for: the most recently used one, unless the
 * player chose to browse without a character. Deriving it from recency rather
 * than storing a pointer means deleting the active character falls back to the
 * next one, and a character renamed or merged by sync stays active.
 */
export function useActiveCharacter(): {
  character: CharacterRecord | null;
  characters: CharacterRecord[];
  loading: boolean;
  browsingWithout: boolean;
} {
  const list = useCharacters();
  const browseWithout = useUserSetting(BROWSE_WITHOUT_KEY, browseWithoutSchema, false);
  const characters = list.data ?? [];
  const browsingWithout = browseWithout.value;
  const character = browsingWithout ? null : (characters[0] ?? null);
  return {
    character,
    characters,
    loading: list.isPending || browseWithout.query.isPending,
    browsingWithout,
  };
}

export function useCharacterActions() {
  const db = useMemo(() => getUserDbClient(), []);
  const qc = useQueryClient();
  const browseWithout = useUserSetting(BROWSE_WITHOUT_KEY, browseWithoutSchema, false);

  const refresh = useCallback(() => qc.invalidateQueries({ queryKey: CHARACTERS_KEY }), [qc]);

  const leaveBrowseWithout = useCallback(async () => {
    if (browseWithout.value) await browseWithout.set(false);
  }, [browseWithout]);

  const create = useMutation({
    mutationFn: async (input: CreateCharacterInput) => {
      const created = await db.createCharacter(input);
      await leaveBrowseWithout();
      return created;
    },
    onSuccess: refresh,
  });

  const update = useMutation({
    mutationFn: ({ id, patch }: { id: number; patch: UpdateCharacterPatch }) =>
      db.updateCharacter(id, patch),
    // Level steps are clicked in quick succession; show each one at once.
    onMutate: async ({ id, patch }) => {
      await qc.cancelQueries({ queryKey: CHARACTERS_KEY });
      qc.setQueryData<CharacterRecord[]>(CHARACTERS_KEY, (prev) =>
        prev?.map((c) =>
          c.id === id
            ? {
                ...c,
                ...(patch.name !== undefined ? { name: patch.name } : {}),
                ...(patch.level !== undefined ? { level: patch.level } : {}),
                ...(patch.jobId !== undefined ? { jobId: patch.jobId } : {}),
              }
            : c,
        ),
      );
    },
    onSettled: refresh,
  });

  const activate = useMutation({
    mutationFn: async (id: number) => {
      const touched = await db.touchCharacter(id);
      await leaveBrowseWithout();
      return touched;
    },
    onSuccess: refresh,
  });

  const remove = useMutation({
    mutationFn: (id: number) => db.deleteCharacter(id),
    onSuccess: refresh,
  });

  const browseWithoutCharacter = useCallback(() => browseWithout.set(true), [browseWithout]);

  return { create, update, activate, remove, browseWithoutCharacter };
}
