import { Monogram } from '@scrolled/design';
import type { CharacterRecord } from '@/db/user';
import { characterHue } from './characterLook';

export function CharacterMonogram({
  character,
  size,
  showLevel,
}: {
  character: Pick<CharacterRecord, 'name' | 'color' | 'level'>;
  size?: number;
  showLevel?: boolean;
}) {
  return (
    <Monogram
      name={character.name}
      hue={characterHue(character)}
      size={size}
      badge={showLevel ? character.level : undefined}
    />
  );
}
