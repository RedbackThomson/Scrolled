import { useState } from 'react';
import { ClipboardPaste, Flag, Pencil, RotateCcw, Search, StickyNote } from 'lucide-react';
import { Button, Callout, ListCard, SectionHeader, TextField } from '@scrolled/design';
import { acceptCurrent, removeCorrection } from '@/lib/edits';
import { correctionText, formatValue } from '@/lib/corrections';
import { useDraft } from '@/stores/draft';
import { useUi } from '@/stores/ui';
import { PasteRowsDialog } from '@/components/save/PasteRowsDialog';

export function CorrectionList() {
  const corrections = useDraft((s) => s.file.corrections);
  const change = useDraft((s) => s.change);
  const results = useUi((s) => s.corrections);
  const notify = useUi((s) => s.notify);
  const [q, setQ] = useState('');
  const [pasting, setPasting] = useState(false);
  const status = new Map(results.map((r) => [r.id, r]));
  const needle = q.trim().toLowerCase();
  const list = corrections.filter(
    (c) =>
      !needle ||
      correctionText(c).toLowerCase().includes(needle) ||
      (c.note ?? '').toLowerCase().includes(needle),
  );
  const flagged = corrections.filter((c) => {
    const s = status.get(c.id)?.status;
    return s === 'changed' || s === 'missing' || s === 'unchanged';
  }).length;
  const revert = (id: string) => {
    change((f) => removeCorrection(f, id));
    notify('Reverted to the game files', true);
  };

  return (
    <section className="mt-4 flex flex-col gap-2">
      <SectionHeader
        title="Corrections"
        icon={Pencil}
        count={corrections.length}
        size="panel"
        level={2}
        action={
          <Button
            size="sm"
            variant="secondary"
            icon={ClipboardPaste}
            onClick={() => setPasting(true)}
          >
            Paste drops or shops…
          </Button>
        }
      />
      {flagged > 0 && (
        <Callout tone="warn" icon={Flag}>
          {flagged === 1 ? '1 correction needs' : `${flagged} corrections need`} a look: the game
          files changed since it was made.
        </Callout>
      )}
      <TextField
        size="sm"
        icon={Search}
        placeholder="Search corrections and notes"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      {list.length === 0 && <div className="text-muted-foreground text-sm italic">None.</div>}
      {list.map((c) => {
        const r = status.get(c.id);
        return (
          <ListCard
            key={c.id}
            style={
              r && r.status !== 'applied'
                ? { borderColor: 'color-mix(in oklab, var(--warn) 60%, transparent)' }
                : undefined
            }
          >
            <div className="flex flex-col gap-1.5 px-3 py-2">
              <div className="flex items-center gap-2">
                <span className="flex-1 text-[13px] font-semibold">{correctionText(c)}</span>
                <Button size="sm" variant="ghost" icon={RotateCcw} onClick={() => revert(c.id)}>
                  Revert
                </Button>
              </div>
              {c.note && (
                <div className="text-muted-foreground flex items-center gap-1 text-xs">
                  <StickyNote size={12} /> {c.note}
                </div>
              )}
              {r?.status === 'changed' && c.kind === 'value' && (
                <Callout tone="warn" icon={Flag}>
                  The game files now say {formatValue(r.current ?? null)}, not {formatValue(c.from)}
                  . Your {formatValue(c.to)} still applies.{' '}
                  <span className="mt-1 inline-flex gap-1.5">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => change((f) => acceptCurrent(f, c.id, r.current ?? null))}
                    >
                      Keep mine
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => revert(c.id)}>
                      Use the game’s
                    </Button>
                  </span>
                </Callout>
              )}
              {r?.status === 'unchanged' && c.kind === 'link' && (
                <Callout tone="warn" icon={Flag}>
                  {c.op === 'add'
                    ? 'The game files now list this link too'
                    : 'The game files no longer list this link'}
                  , so this does nothing. It is kept until you remove it.
                </Callout>
              )}
              {r?.status === 'missing' && (
                <Callout tone="warn" icon={Flag}>
                  {c.kind === 'value'
                    ? c.entity.name || `Entry ${c.entity.id}`
                    : 'Something this points to'}{' '}
                  is no longer in the game files, so this does nothing. It is kept until you remove
                  it.
                </Callout>
              )}
            </div>
          </ListCard>
        );
      })}
      <PasteRowsDialog open={pasting} onClose={() => setPasting(false)} />
    </section>
  );
}
