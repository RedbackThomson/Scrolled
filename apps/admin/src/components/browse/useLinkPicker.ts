import { useState } from 'react';
import type { ContentType, LinkCorrection } from '@scrolled/game-db/db/content';
import { plural } from '@/lib/text';

type Entry = { id: number; name: string };

export interface PickRequest {
  title: string;
  link: LinkCorrection['link'];
  /** The types the author searches */
  types: ContentType[];
  /** Entries on the other end; each picked entry is linked to every one */
  fixed: Entry[];
  /** Whether the fixed entries sit on the link's `from` side */
  fixedSide: 'from' | 'to';
}

export interface LinkPickerState {
  request: PickRequest | null;
  open: (r: PickRequest) => void;
  openBulkMap: (mobs: Entry[]) => void;
  close: () => void;
}

export function useLinkPicker(): LinkPickerState {
  const [request, setRequest] = useState<PickRequest | null>(null);
  return {
    request,
    open: setRequest,
    openBulkMap: (mobs) =>
      setRequest({
        title: `Add ${plural(mobs.length, 'mob')} to a map`,
        link: 'mobMap',
        types: ['map'],
        fixed: mobs,
        fixedSide: 'from',
      }),
    close: () => setRequest(null),
  };
}
