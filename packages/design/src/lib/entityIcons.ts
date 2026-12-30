import {
  GitBranch,
  Map as MapIcon,
  Package,
  ScrollText,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Users,
  type LucideIcon,
} from 'lucide-react';

export type EntityIconKind =
  | 'item'
  | 'equip'
  | 'weapon'
  | 'mob'
  | 'npc'
  | 'map'
  | 'quest'
  | 'questChain'
  | 'skill';

/** The glyph for each kind of entry, shared so every app draws the same one. */
export const ENTITY_ICONS: Readonly<Record<EntityIconKind, LucideIcon>> = {
  item: Package,
  equip: Shield,
  weapon: Swords,
  mob: Skull,
  npc: Users,
  map: MapIcon,
  quest: ScrollText,
  questChain: GitBranch,
  skill: Sparkles,
};
