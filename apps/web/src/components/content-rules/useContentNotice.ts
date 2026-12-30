import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { EntityKind } from '@scrolled/game-db/db/types';
import {
  CONTENT_FIELDS,
  EDIT_FIELDS,
  LINK_LABELS,
  type HiddenKind,
} from '@scrolled/game-db/db/content';
import { getDbClient } from '@/db';

const HIDDEN_KINDS: Partial<Record<EntityKind, HiddenKind>> = {
  item: 'item',
  equip: 'equip',
  mob: 'mob',
  npc: 'npc',
  map: 'map',
  quest: 'quest',
};

function fieldLabel(field: string): string {
  if (field in LINK_LABELS) return LINK_LABELS[field as keyof typeof LINK_LABELS];
  for (const list of [...Object.values(EDIT_FIELDS), ...Object.values(CONTENT_FIELDS)]) {
    const f = list.find((x) => x.id === field);
    if (f) return f.label;
  }
  return field;
}

export interface ContentNotice {
  hidden: boolean;
  reason: string | null;
  edits: { label: string; note: string | null }[];
}

export function useContentNotice(entity: EntityKind, id: number): ContentNotice | null {
  const kind = HIDDEN_KINDS[entity];
  const db = useMemo(() => getDbClient(), []);
  const q = useQuery({
    queryKey: ['content-notice', kind, id],
    enabled: !!kind,
    queryFn: async (): Promise<ContentNotice> => {
      const [info, edits] = await Promise.all([
        db.getHiddenInfo(kind!, id),
        db.getAuthorEdits(kind!, id),
      ]);
      return { ...info, edits: edits.map((e) => ({ label: fieldLabel(e.field), note: e.note })) };
    },
  });
  return q.data ?? null;
}
