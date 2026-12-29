import { ArrowDown, ArrowUp, EyeOff, UserPlus } from 'lucide-react';
import { CommandGroup, CommandItem as CommandItemPrimitive } from '@scrolled/design';
import { CharacterMonogram } from '@/components/characters/CharacterMonogram';
import { useCharacterSummary } from '@/components/characters/useCharacterSummary';
import { PaletteIcon } from '@/components/command-palette/PaletteIcon';
import { MAX_CHARACTERS, MAX_CHARACTER_LEVEL, MIN_CHARACTER_LEVEL } from '@/db/user';
import { useActiveCharacter, useCharacterActions } from '@/hooks/useCharacters';
import { useCharacterEditor } from '@/stores/characterEditor';
import { useCommandPalette } from '@/stores/useCommandPalette';

function fuzzy(q: string, hay: string): boolean {
  const t = q.trim().toLowerCase();
  if (!t) return true;
  return hay.toLowerCase().includes(t);
}

/** Switching and levelling the character; query-gated so a cold palette stays short. */
export function CharactersProvider() {
  const query = useCommandPalette((s) => s.query);
  const setOpen = useCommandPalette((s) => s.setOpen);
  const { character, characters } = useActiveCharacter();
  const { activate, update, browseWithoutCharacter } = useCharacterActions();
  const openAdd = useCharacterEditor((s) => s.openAdd);
  const summary = useCharacterSummary();

  if (!query.trim()) return null;

  const run = (fn: () => void) => () => {
    fn();
    setOpen(false);
  };

  const switches = characters
    .filter((c) => c.id !== character?.id)
    .filter((c) => fuzzy(query, `switch character ${c.name} ${summary(c)}`))
    .slice(0, 5);

  const level = (delta: 1 | -1) =>
    character &&
    character.level + delta >= MIN_CHARACTER_LEVEL &&
    character.level + delta <= MAX_CHARACTER_LEVEL &&
    fuzzy(query, `level ${delta > 0 ? 'up' : 'down'} ${character.name}`)
      ? character
      : null;
  const up = level(1);
  const down = level(-1);
  const add = characters.length < MAX_CHARACTERS && fuzzy(query, 'add character new');
  const without = character && fuzzy(query, 'browse without a character');

  if (switches.length === 0 && !up && !down && !add && !without) return null;

  return (
    <CommandGroup heading="Characters">
      {up && (
        <CommandItemPrimitive
          value="character-level-up"
          onSelect={run(() => update.mutate({ id: up.id, patch: { level: up.level + 1 } }))}
        >
          <PaletteIcon icon={ArrowUp} />
          <span className="min-w-0 flex-1 truncate">
            Level up {up.name} to {up.level + 1}
          </span>
        </CommandItemPrimitive>
      )}
      {down && (
        <CommandItemPrimitive
          value="character-level-down"
          onSelect={run(() => update.mutate({ id: down.id, patch: { level: down.level - 1 } }))}
        >
          <PaletteIcon icon={ArrowDown} />
          <span className="min-w-0 flex-1 truncate">
            Level down {down.name} to {down.level - 1}
          </span>
        </CommandItemPrimitive>
      )}
      {switches.map((c) => (
        <CommandItemPrimitive
          key={c.id}
          value={`character-switch-${c.id}`}
          onSelect={run(() => activate.mutate(c.id))}
        >
          <CharacterMonogram character={c} size={30} />
          <span className="min-w-0 flex-1 truncate">Switch to {c.name}</span>
          <span className="text-muted-foreground shrink-0 text-xs">{summary(c, true)}</span>
        </CommandItemPrimitive>
      ))}
      {add && (
        <CommandItemPrimitive value="character-add" onSelect={run(openAdd)}>
          <PaletteIcon icon={UserPlus} />
          <span>Add character</span>
        </CommandItemPrimitive>
      )}
      {without && (
        <CommandItemPrimitive
          value="character-none"
          onSelect={run(() => void browseWithoutCharacter())}
        >
          <PaletteIcon icon={EyeOff} />
          <span>Browse without a character</span>
        </CommandItemPrimitive>
      )}
    </CommandGroup>
  );
}
