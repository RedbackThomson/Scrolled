import { UserPlus, X } from 'lucide-react';
import { cn } from '@scrolled/design';
import type { CharacterRecord } from '@/db/user';
import { useActiveCharacter } from '@/hooks/useCharacters';
import { useCharacterEditor } from '@/stores/characterEditor';
import { CharacterMonogram } from './CharacterMonogram';
import { characterHue } from './characterLook';

/**
 * Fills a list page's filters for the active character, or clears them again.
 * With no characters at all it offers to add one; a player who chose to browse
 * without a character doesn't see it.
 */
export function ForCharacterButton({
  character,
  applied,
  onToggle,
  size = 'md',
}: {
  character: CharacterRecord | null;
  applied: boolean;
  onToggle: () => void;
  size?: 'md' | 'lg';
}) {
  const { characters } = useActiveCharacter();
  const openAdd = useCharacterEditor((s) => s.openAdd);
  const height = size === 'lg' ? 'min-h-9' : 'min-h-[30px]';

  if (!character) {
    if (characters.length > 0) return null;
    return (
      <button
        type="button"
        onClick={openAdd}
        className={cn(
          'sc-focus-ring text-muted-foreground hover:text-foreground inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border-2 border-dashed border-[var(--border-1)] px-3 text-[13px] font-bold',
          height,
        )}
      >
        <UserPlus className="h-3.5 w-3.5" />
        For my character
      </button>
    );
  }

  const hue = characterHue(character);
  return (
    <button
      type="button"
      aria-pressed={applied}
      onClick={onToggle}
      title={applied ? `Remove ${character.name}'s filters` : `Filter for ${character.name}`}
      className={cn(
        'sc-focus-ring inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border-2 py-0.5 pl-0.5 pr-2.5 text-[13px] font-bold',
        height,
        !applied && 'border-dashed',
      )}
      style={{
        borderColor: `oklch(0.65 0.13 ${hue})`,
        background: applied
          ? `color-mix(in oklab, oklch(0.7 0.12 ${hue}) 18%, var(--surface-card))`
          : 'transparent',
        color: 'var(--text-1)',
      }}
    >
      <CharacterMonogram character={character} size={22} />
      For {character.name}
      {applied && <X className="text-muted-foreground h-3.5 w-3.5" />}
    </button>
  );
}

/** The tiny monogram marking a filter the character filled in. */
export function CharacterFilterMarker({ character }: { character: CharacterRecord }) {
  return <CharacterMonogram character={character} size={16} />;
}
