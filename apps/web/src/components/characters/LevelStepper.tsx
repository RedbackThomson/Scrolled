import { NumberStepper } from '@scrolled/design';
import { MAX_CHARACTER_LEVEL, MIN_CHARACTER_LEVEL, type CharacterRecord } from '@/db/user';
import { useCharacterActions } from '@/hooks/useCharacters';

/** Saves on every click, so a stale level is one click from fixed. */
export function LevelStepper({ character }: { character: CharacterRecord }) {
  const { update } = useCharacterActions();
  return (
    <NumberStepper
      label="Lvl"
      ariaLabel={`${character.name}'s level`}
      value={character.level}
      min={MIN_CHARACTER_LEVEL}
      max={MAX_CHARACTER_LEVEL}
      onChange={(level) => update.mutate({ id: character.id, patch: { level } })}
    />
  );
}
