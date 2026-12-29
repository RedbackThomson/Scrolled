import { PencilLine } from 'lucide-react';
import { Chip } from '@scrolled/design';
import type { ContentNotice } from './useContentNotice';

/** A quiet marker that some details come from the site's author, not the game files. */
export function AuthorEditsChip({ edits }: { edits: ContentNotice['edits'] }) {
  const detail = edits.map((e) => (e.note ? `${e.label}: ${e.note}` : e.label)).join('\n');
  return (
    <span title={`Corrected by the site’s author\n${detail}`}>
      <Chip icon={PencilLine}>Corrected</Chip>
    </span>
  );
}
