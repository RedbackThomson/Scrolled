import { useState } from 'react';
import { X } from 'lucide-react';
import { Button, Chip, IconButton, Panel } from '@scrolled/design';
import type { RulesFile } from '@scrolled/game-db/db/content';
import { combineExceptions, compareFiles } from '@/lib/compareFiles';
import { plural } from '@/lib/text';
import { useDraft } from '@/stores/draft';
import { useUi } from '@/stores/ui';

type Pick = 'mine' | 'theirs' | 'theirsNote';

export function CompareBox({
  fileName,
  theirs,
  onClose,
}: {
  fileName: string;
  theirs: RulesFile;
  onClose: () => void;
}) {
  const file = useDraft((s) => s.file);
  const change = useDraft((s) => s.change);
  const notify = useUi((s) => s.notify);
  // Compare against the file as it was when opened, so picks don't reshuffle the list.
  const [cmp] = useState(() => compareFiles(file, theirs));
  const [picks, setPicks] = useState<Record<string, Pick>>({});
  const [combined, setCombined] = useState(false);

  const pick = (key: string, p: Pick) => {
    const item = cmp.items.find((i) => i.key === key);
    if (!item) return;
    if (p !== 'mine') change((f) => item.apply(f, p === 'theirsNote'));
    setPicks((s) => ({ ...s, [key]: p }));
  };

  return (
    <Panel variant="rim" padding={14} gap={8}>
      <div className="flex items-center gap-2">
        <b className="min-w-0 flex-1 truncate text-sm">{fileName}</b>
        <IconButton icon={X} label="Close comparison" variant="ghost" size={28} onClick={onClose} />
      </div>
      <div className="text-muted-foreground text-xs">Nothing changes until you pick.</div>
      {cmp.exceptions.length > 0 && (
        <div className="border-muted flex flex-col gap-1.5 border-t pt-2">
          <div className="text-[12.5px] font-bold">
            Their {plural(cmp.exceptions.length, 'entry', 'entries')} kept visible
          </div>
          <div className="text-muted-foreground text-xs">
            You have no choice about these. Combining adds them to yours.
          </div>
          {combined ? (
            <Chip tone="ok">Combined</Chip>
          ) : (
            <div>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  change((f) => combineExceptions(f, cmp.exceptions));
                  setCombined(true);
                  notify(`Combined ${plural(cmp.exceptions.length, 'exception')}`, true);
                }}
              >
                Combine exceptions
              </Button>
            </div>
          )}
        </div>
      )}
      {cmp.items.length === 0 && cmp.exceptions.length === 0 && (
        <div className="text-sm">These files agree. There’s nothing to pick.</div>
      )}
      {cmp.items.map((item) => (
        <div key={item.key} className="border-muted flex flex-col gap-1 border-t pt-2">
          <div className="text-[12.5px] font-bold">{item.label}</div>
          <dl className="text-muted-foreground grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
            <dt className="font-semibold">Yours</dt>
            <dd>{item.mine}</dd>
            <dt className="font-semibold">Theirs</dt>
            <dd>{item.theirs}</dd>
            {item.noteConflict && (
              <>
                <dt className="font-semibold">Your note</dt>
                <dd>“{item.noteConflict.mine}”</dd>
                <dt className="font-semibold">Their note</dt>
                <dd>“{item.noteConflict.theirs}”</dd>
              </>
            )}
          </dl>
          {picks[item.key] ? (
            <div>
              <Chip tone="ok">
                {picks[item.key] === 'mine'
                  ? 'Kept yours'
                  : picks[item.key] === 'theirsNote'
                    ? 'Used theirs and their note'
                    : 'Used theirs'}
              </Chip>
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              <Button size="sm" variant="secondary" onClick={() => pick(item.key, 'mine')}>
                Keep yours
              </Button>
              <Button size="sm" variant="secondary" onClick={() => pick(item.key, 'theirs')}>
                Use theirs
              </Button>
              {item.noteConflict && (
                <Button size="sm" variant="ghost" onClick={() => pick(item.key, 'theirsNote')}>
                  Use theirs and their note
                </Button>
              )}
            </div>
          )}
        </div>
      ))}
    </Panel>
  );
}
