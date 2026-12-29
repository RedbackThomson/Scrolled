import { COLLECTION_COLORS } from '@/components/collections/colorRegistry';
import type { CharacterRecord } from '@/db/user';

/** Characters share the collection palette, minus its neutral entry. */
export const CHARACTER_COLORS = COLLECTION_COLORS.filter((c) => c.hue !== null);

export function characterHue(c: Pick<CharacterRecord, 'color' | 'name'>): number {
  const named = CHARACTER_COLORS.find((o) => o.name === c.color);
  if (named?.hue != null) return named.hue;
  // A stable fallback so an uncoloured character keeps its colour between visits.
  let h = 0;
  for (const ch of c.name) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return CHARACTER_COLORS[Math.abs(h) % CHARACTER_COLORS.length]!.hue!;
}

/** The colour a new character starts with, cycling so a fresh list isn't all one colour. */
export function nextCharacterColor(existing: number): string {
  return CHARACTER_COLORS[existing % CHARACTER_COLORS.length]!.name;
}
