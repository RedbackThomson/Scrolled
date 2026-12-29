import type { LucideIcon } from 'lucide-react';
import type { ColumnFilter } from './types';

/** A named filter set shown as a tile above a list page. */
export interface ListPreset {
  id: string;
  label: string;
  icon: LucideIcon;
  /** Tile hue (0–360). */
  hue: number;
  /** Column id → filter; applying the preset replaces every active filter. */
  filters: Record<string, ColumnFilter>;
}

/** True when the active filters are exactly the preset's. */
export function presetMatches(preset: ListPreset, active: Record<string, ColumnFilter>): boolean {
  const keys = Object.keys(preset.filters);
  if (keys.length !== Object.keys(active).length) return false;
  return keys.every((k) => JSON.stringify(active[k]) === JSON.stringify(preset.filters[k]));
}

/** A column pinned to a list page's facet bar. */
export interface FacetDef {
  columnId: string;
  label: string;
  /** Pill fill when active (0–360). */
  hue: number;
  /** Number columns: preset ranges shown as chips under the slider. */
  quickRanges?: readonly { label: string; value: [number, number] }[];
  /** A character-level column: offers the job brackets and takes bare ranges like "30-50". */
  level?: boolean;
}
