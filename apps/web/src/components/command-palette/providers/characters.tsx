import type { ReactNode } from 'react';
import { ArrowDown, ArrowUp, EyeOff, UserPlus } from 'lucide-react';
import { CommandGroup, CommandItem as CommandItemPrimitive } from '@scrolled/design';
import { CharacterMonogram } from '@/components/characters/CharacterMonogram';
import { useCharacterSummary } from '@/components/characters/useCharacterSummary';
import { PaletteIcon } from '@/components/command-palette/PaletteIcon';
import { MAX_CHARACTERS, MAX_CHARACTER_LEVEL, MIN_CHARACTER_LEVEL } from '@/db/user';
import { useActiveCharacter, useCharacterActions } from '@/hooks/useCharacters';
import { useCharacterEditor } from '@/stores/characterEditor';
import { useCommandPalette } from '@/stores/useCommandPalette';
import { clearlyMeant, isLooseMatch } from '@/components/command-palette/commandMatch';

const MAX_SWITCHES = 5;

interface CharacterCommand {
  value: string;
  /** Text that, typed far enough, can only mean this command. */
  phrases: string[];
  kind?: string;
  /** Everything a looser search may hit. */
  haystack: string;
  icon: ReactNode;
  label: string;
  detail?: string;
  run: () => void;
}

/**
 * Switching and levelling the character. Mounted twice: `top` sits above search
 * results and shows only what the typed text clearly means, so an ordinary
 * item or quest search is never pushed down; `rest` sits below and shows the
 * other matches.
 */
export function CharactersProvider({ placement }: { placement: 'top' | 'rest' }) {
  const query = useCommandPalette((s) => s.query);
  const setOpen = useCommandPalette((s) => s.setOpen);
  const { character, characters } = useActiveCharacter();
  const { activate, update, browseWithoutCharacter } = useCharacterActions();
  const openAdd = useCharacterEditor((s) => s.openAdd);
  const summary = useCharacterSummary();

  if (!query.trim()) return null;

  const commands: CharacterCommand[] = [];
  if (character) {
    const name = character.name.toLowerCase();
    if (character.level < MAX_CHARACTER_LEVEL) {
      commands.push({
        value: 'character-level-up',
        phrases: [`level up ${name}`, `lvl up ${name}`],
        haystack: `level lvl up ${name} character characters`,
        icon: <PaletteIcon icon={ArrowUp} />,
        label: `Level up ${character.name} to ${character.level + 1}`,
        run: () => update.mutate({ id: character.id, patch: { level: character.level + 1 } }),
      });
    }
    if (character.level > MIN_CHARACTER_LEVEL) {
      commands.push({
        value: 'character-level-down',
        phrases: [`level down ${name}`, `lvl down ${name}`],
        haystack: `level lvl down ${name} character characters`,
        icon: <PaletteIcon icon={ArrowDown} />,
        label: `Level down ${character.name} to ${character.level - 1}`,
        run: () => update.mutate({ id: character.id, patch: { level: character.level - 1 } }),
      });
    }
  }
  for (const c of characters) {
    if (c.id === character?.id) continue;
    const name = c.name.toLowerCase();
    commands.push({
      value: `character-switch-${c.id}`,
      phrases: [`switch to ${name}`, `switch character ${name}`, name],
      kind: 'switch',
      haystack: `switch to ${name} character characters`,
      icon: <CharacterMonogram character={c} size={30} />,
      label: `Switch to ${c.name}`,
      detail: summary(c, true),
      run: () => activate.mutate(c.id),
    });
  }
  if (characters.length < MAX_CHARACTERS) {
    commands.push({
      value: 'character-add',
      phrases: ['add character', 'new character', 'add a character'],
      haystack: 'add new character characters',
      icon: <PaletteIcon icon={UserPlus} />,
      label: 'Add character',
      run: openAdd,
    });
  }
  if (character) {
    commands.push({
      value: 'character-none',
      phrases: ['browse without a character', 'browse without character'],
      haystack: 'browse without a character characters none',
      icon: <PaletteIcon icon={EyeOff} />,
      label: 'Browse without a character',
      run: () => void browseWithoutCharacter(),
    });
  }

  const meant = new Set(
    clearlyMeant(
      query,
      commands.map((c) => ({ id: c.value, phrases: c.phrases, kind: c.kind })),
    ),
  );
  // Characters arrive most recently used first, so the cap keeps the likeliest.
  const capSwitches = (list: CharacterCommand[]) => {
    let switches = 0;
    return list.filter((c) => c.kind !== 'switch' || ++switches <= MAX_SWITCHES);
  };
  const top = capSwitches(commands.filter((c) => meant.has(c.value)));
  const items =
    placement === 'top'
      ? top
      : capSwitches(commands.filter((c) => !top.includes(c) && isLooseMatch(query, c.haystack)));
  if (items.length === 0) return null;

  return (
    <CommandGroup heading="Characters">
      {items.map((c) => (
        <CommandItemPrimitive
          key={c.value}
          value={c.value}
          onSelect={() => {
            c.run();
            setOpen(false);
          }}
        >
          {c.icon}
          <span className="min-w-0 flex-1 truncate">{c.label}</span>
          {c.detail && <span className="text-muted-foreground shrink-0 text-xs">{c.detail}</span>}
        </CommandItemPrimitive>
      ))}
    </CommandGroup>
  );
}
