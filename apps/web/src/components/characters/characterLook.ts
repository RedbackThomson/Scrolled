import { COLLECTION_COLORS } from '@/components/collections/colorRegistry';
import type { CharacterRecord } from '@/db/user';

/** Characters share the collection palette, minus its neutral entry. */
export const CHARACTER_COLORS = COLLECTION_COLORS.filter((c) => c.hue !== null);

/** The colour a character shows in: its saved one, or a stable pick from its name. */
export function characterColor(c: Pick<CharacterRecord, 'color' | 'name'>): string {
  if (CHARACTER_COLORS.some((o) => o.name === c.color)) return c.color!;
  let h = 0;
  for (const ch of c.name) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return CHARACTER_COLORS[Math.abs(h) % CHARACTER_COLORS.length]!.name;
}

export function characterHue(c: Pick<CharacterRecord, 'color' | 'name'>): number {
  const name = characterColor(c);
  return CHARACTER_COLORS.find((o) => o.name === name)!.hue!;
}

/** The colour a new character starts with, cycling so a fresh list isn't all one colour. */
export function nextCharacterColor(existing: number): string {
  return CHARACTER_COLORS[existing % CHARACTER_COLORS.length]!.name;
}
