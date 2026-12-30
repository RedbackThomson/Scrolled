import { useState } from 'react';
import { Check } from 'lucide-react';
import {
  Button,
  Chip,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TextArea,
} from '@scrolled/design';
import type { PasteRow } from '@scrolled/game-db/db/content';
import { getAdmin } from '@/lib/client';
import { addLink } from '@/lib/edits';
import { plural } from '@/lib/text';
import { useDraft } from '@/stores/draft';
import { useUi } from '@/stores/ui';

function RowStatus({ row }: { row: PasteRow }) {
  const close = row.close?.length ? ` ${row.close.length} close: ${row.close.join(', ')}` : '';
  switch (row.status) {
    case 'ready':
      return (
        <Chip tone="ok" icon={Check}>
          Ready
        </Chip>
      );
    case 'already':
      return <Chip tone="gold">Already listed</Chip>;
    case 'noMob':
      return (
        <span className="text-xs font-semibold text-[var(--danger)]">
          No mob named “{row.mobText}”.{close}
        </span>
      );
    case 'noItem':
      return (
        <span className="text-xs font-semibold text-[var(--danger)]">
          No item named “{row.itemText}”.{close}
        </span>
      );
    default:
      return (
        <span className="text-xs font-semibold text-[var(--danger)]">
          Needs two columns: mob, then item.
        </span>
      );
  }
}

/** Paste a table of mob and item pairs, check every row, then add the ones that are ready. */
export function PasteDropsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [text, setText] = useState('');
  const [rows, setRows] = useState<PasteRow[] | null>(null);
  const [checking, setChecking] = useState(false);
  const change = useDraft((s) => s.change);
  const notify = useUi((s) => s.notify);
  const ready = (rows ?? []).filter((r) => r.status === 'ready' && r.mob && r.item);

  const check = async () => {
    setChecking(true);
    try {
      setRows(await getAdmin().resolvePairs(text));
    } finally {
      setChecking(false);
    }
  };
  const add = () => {
    change((f) =>
      ready.reduce(
        (acc, r) =>
          addLink(
            acc,
            'mobDrop',
            { id: r.mob!.id, name: r.mob!.name },
            { id: r.item!.id, name: r.item!.name },
          ),
        f,
      ),
    );
    notify(`Added ${plural(ready.length, 'link')}`, true);
    setText('');
    setRows(null);
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-[680px]">
        <DialogHeader>
          <div className="flex flex-col gap-0.5">
            <DialogTitle>Add many links</DialogTitle>
            <DialogDescription>
              Paste two columns: mob, then item. Names or IDs both work.
            </DialogDescription>
          </div>
        </DialogHeader>
        <DialogBody className="flex max-h-[60vh] flex-col gap-3 overflow-auto">
          <TextArea
            mono
            rows={6}
            aria-label="Pasted table"
            placeholder={'Mob\tItem'}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setRows(null);
            }}
          />
          {rows && (
            <>
              <div className="text-sm font-bold">Check before adding</div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Mob</TableHead>
                    <TableHead>Item</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => (
                    <TableRow key={r.line}>
                      <TableCell>{r.mob?.name ?? r.mobText}</TableCell>
                      <TableCell>{r.item?.name ?? r.itemText}</TableCell>
                      <TableCell>
                        <RowStatus row={r} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          {rows ? (
            <Button disabled={!ready.length} onClick={add}>
              Add {plural(ready.length, 'link')}
            </Button>
          ) : (
            <Button disabled={!text.trim() || checking} onClick={() => void check()}>
              Check
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
