// Home-page layout model.
//
// Each widget the user can show/hide/reorder is identified by a stable
// `HomeSectionId`. The persisted layout is one ordered list of
// `{ id, visible }` entries — adding a new widget in code means
// appending its id here; old saved layouts still load because the
// reconciler in `useHomeLayout` merges saved order against the current
// registry rather than replacing it.

import { z } from 'zod';

export const HOME_SECTION_IDS = [
  'continue',
  'character',
  'areas',
  'pinned-collections',
  'pinned-searches',
  'browse',
  'library',
] as const;

export type HomeSectionId = (typeof HOME_SECTION_IDS)[number];

/** Display name shown in the hidden-sections strip and on each section's
 *  header during edit mode. Kept here so the layout reducer can label
 *  hidden rows without importing the widget components. */
export const HOME_SECTION_LABEL: Record<HomeSectionId, string> = {
  continue: 'Continue',
  character: 'Your character',
  areas: 'Areas by town',
  'pinned-collections': 'Pinned collections',
  'pinned-searches': 'Saved searches',
  browse: 'Browse',
  library: 'Library',
};

/** Ids a saved layout may still hold for a section that has since been renamed. */
const RENAMED_SECTIONS: Readonly<Record<string, HomeSectionId>> = {
  regions: 'areas',
};

/** Default order, used by first-time visitors and as the baseline the
 *  reconciler appends to when new sections ship after a saved layout. */
export const DEFAULT_HOME_LAYOUT: HomeLayoutEntry[] = HOME_SECTION_IDS.map((id) => ({
  id,
  visible: true,
}));

export const homeSectionIdSchema = z.enum(HOME_SECTION_IDS);

// Saved ids stay plain strings so a layout naming a retired or renamed section
// still parses; `reconcileLayout` decides what each one means today.
export const homeLayoutEntrySchema = z.object({
  id: z.string(),
  visible: z.boolean(),
});

export const homeLayoutSchema = z.object({
  entries: z.array(homeLayoutEntrySchema),
});

export type HomeLayout = z.infer<typeof homeLayoutSchema>;
export interface HomeLayoutEntry {
  id: HomeSectionId;
  visible: boolean;
}

/**
 * Merge a saved layout with the canonical id list.
 *
 *   - Saved entries keep their order and `visible` flag.
 *   - Renamed sections keep the old entry's place and visibility.
 *   - Ids missing from the saved layout are inserted after the section that
 *     precedes them in the default order, so a new section lands where it was
 *     designed to sit rather than at the bottom.
 *   - Saved ids no longer in the registry are dropped.
 *
 * Pure function so the unit case is testable without React.
 */
export function reconcileLayout(saved: HomeLayout | null | undefined): HomeLayoutEntry[] {
  const knownIds = new Set<string>(HOME_SECTION_IDS);
  const out: HomeLayoutEntry[] = [];
  const seen = new Set<HomeSectionId>();
  for (const entry of saved?.entries ?? []) {
    const id = (RENAMED_SECTIONS[entry.id] ?? entry.id) as HomeSectionId;
    if (!knownIds.has(id) || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, visible: entry.visible });
  }
  HOME_SECTION_IDS.forEach((id, i) => {
    if (seen.has(id)) return;
    const before = HOME_SECTION_IDS.slice(0, i)
      .reverse()
      .find((b) => seen.has(b));
    const at = before ? out.findIndex((e) => e.id === before) + 1 : 0;
    out.splice(at, 0, { id, visible: true });
    seen.add(id);
  });
  return out;
}

/** Move the entry at `from` to `to` in a new array. Out-of-range
 *  arguments are clamped; callers don't need to validate. */
export function moveEntry<T>(arr: T[], from: number, to: number): T[] {
  const n = arr.length;
  if (n <= 1) return arr.slice();
  const fromClamped = Math.max(0, Math.min(n - 1, from));
  const toClamped = Math.max(0, Math.min(n - 1, to));
  if (fromClamped === toClamped) return arr.slice();
  const copy = arr.slice();
  const [item] = copy.splice(fromClamped, 1);
  if (item === undefined) return arr.slice();
  copy.splice(toClamped, 0, item);
  return copy;
}
