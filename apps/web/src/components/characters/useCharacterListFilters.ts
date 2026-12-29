import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { weaponTypesForJob } from '@scrolled/game-db/domain/classWeapons';
import { getDbClient, type ColumnFilter } from '@/db';
import type { CharacterRecord } from '@/db/user';
import { useActiveCharacter } from '@/hooks/useCharacters';
import { useJobsMap } from '@/hooks/useJobs';
import { characterListFilters, type CharacterListScope } from './characterFilters';

export interface CharacterListFilters {
  character: CharacterRecord;
  filters: Record<string, ColumnFilter>;
}

/** The active character's filters for a list page; null without a character. */
export function useCharacterListFilters(
  scope: CharacterListScope | undefined,
): CharacterListFilters | null {
  const { character } = useActiveCharacter();
  const jobs = useJobsMap();
  const client = useMemo(() => getDbClient(), []);
  const factsQ = useQuery({
    queryKey: ['db', 'class-weapon-facts'],
    queryFn: () => client.getClassWeaponFacts(),
    staleTime: Infinity,
    enabled: scope === 'weapon' && character?.jobId != null,
  });

  return useMemo(() => {
    if (!character || !scope) return null;
    const weaponTypes =
      scope === 'weapon' && character.jobId != null && factsQ.data
        ? weaponTypesForJob(character.jobId, factsQ.data)
        : null;
    const jobIds = new Set(jobs.keys());
    return { character, filters: characterListFilters(scope, character, { jobIds, weaponTypes }) };
  }, [character, jobs, factsQ.data, scope]);
}
