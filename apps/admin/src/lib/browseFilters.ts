import {
  Map as MapIcon,
  Package,
  ScrollText,
  Shield,
  Skull,
  Swords,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { ColumnFilter, FacetDef, FilterableCol } from '@scrolled/list-filters';
import { LETTERS, filterColumns, type ContentType } from '@scrolled/game-db/db/content';

/** The admin-only column that filters by what the draft decides. */
export const STATUS = 'status';
const STATUS_VALUES = ['visible', 'hidden'] as const;
const STATUS_LABELS: Record<string, string> = { visible: 'Visible', hidden: 'Hidden' };

export const TYPE_ICONS: Record<ContentType, LucideIcon> = {
  quest: ScrollText,
  mob: Skull,
  item: Package,
  equip: Shield,
  weapon: Swords,
  map: MapIcon,
  npc: Users,
};

/** Every filter column for a type: the shared field list, then status. */
export function browseColumns(
  type: ContentType,
  choices: Record<string, readonly string[]>,
  today: string,
): FilterableCol[] {
  return [
    ...filterColumns(type, { choices, today }),
    {
      id: STATUS,
      label: 'Status',
      type: 'enum',
      enumOptions: STATUS_VALUES,
      enumLabel: (v) => STATUS_LABELS[v] ?? v,
    },
  ];
}

const facet = (columnId: string, label: string, hue: number, extra: Partial<FacetDef> = {}) => ({
  columnId,
  label,
  hue,
  ...extra,
});

/** The pills each type pins to its bar; everything else sits behind More. */
export const BROWSE_FACETS: Record<ContentType, FacetDef[]> = {
  quest: [
    facet('level', 'Level', 148, { level: true }),
    facet('ends', 'Ends', 295),
    facet(`name${LETTERS}`, 'Letters', 260),
    facet(STATUS, 'Status', 20),
  ],
  mob: [
    facet('level', 'Level', 148, { level: true }),
    facet('boss', 'Boss', 45),
    facet('maps', 'Maps', 185),
    facet(STATUS, 'Status', 20),
  ],
  item: [
    facet('category', 'Category', 70),
    facet('questItem', 'Quest item', 295),
    facet('knownSource', 'Known source', 148),
    facet(STATUS, 'Status', 20),
  ],
  equip: [
    facet('slot', 'Slot', 235),
    facet('level', 'Required level', 148, { level: true }),
    facet(STATUS, 'Status', 20),
  ],
  weapon: [
    facet('weaponType', 'Type', 235),
    facet('level', 'Required level', 148, { level: true }),
    facet(STATUS, 'Status', 20),
  ],
  map: [facet('named', 'Named', 185), facet('area', 'Area', 150), facet(STATUS, 'Status', 20)],
  npc: [
    facet('placeholder', 'Placeholder', 150),
    facet('maps', 'Maps', 185),
    facet(STATUS, 'Status', 20),
  ],
};

/** Splits off the status filter, which picks by decision rather than by content. */
export function splitStatus(filters: Record<string, ColumnFilter>): {
  status: 'all' | 'visible' | 'hidden';
  content: Record<string, ColumnFilter>;
} {
  const { [STATUS]: status, ...content } = filters;
  const values = status?.kind === 'enum' ? status.values : [];
  return {
    status: values.length === 1 ? (values[0] as 'visible' | 'hidden') : 'all',
    content,
  };
}
