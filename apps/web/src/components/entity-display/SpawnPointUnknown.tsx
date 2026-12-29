import { MapPinOff } from 'lucide-react';
import { IconHint } from '@scrolled/design';

/** Row marker for a mob/map pair the Monster Book lists but the map data never spawns. */
export function SpawnPointUnknown() {
  return (
    <IconHint
      icon={MapPinOff}
      label="The Monster Book lists this mob here, but the map has no spawn point for it, so it has no grind score."
    />
  );
}
