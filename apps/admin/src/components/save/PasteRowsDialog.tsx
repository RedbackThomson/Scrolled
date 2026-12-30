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
  Segmented,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TextArea,
} from '@scrolled/design';
import type { PasteKind, PasteRow, RulesFile } from '@scrolled/game-db/db/content';
import { getAdmin } from '@/lib/client';
import { addLink, addSourceItems, setShop } from '@/lib/edits';
import { plural } from '@/lib/text';
import { useDraft } from '@/stores/draft';
import { useUi } from '@/stores/ui';
import { priceText } from '@/lib/price';

export type PasteMode = { kind: 'drops' } | { kind: 'shop' } | { kind: 'source'; sourceId: string };

const COPY: Record<
  PasteKind,
  {
    title: string;
    hint: string;
    placeholder: string;
    heads: string[];
    extra?: string;
    unit: string;
  }
> = {
  drops: {
    title: 'Add many drops',
    hint: 'Paste two columns: mob, then item. Names or IDs both work.',
    placeholder: 'Mob\tItem',
    heads: ['Mob', 'Item'],
    unit: 'drop',
  },
  shop: {
    title: 'Add many shop items',
    hint: 'Paste NPC, item and price. A price is mesos, or a number and an item such as “3 Ticket”.',
    placeholder: 'NPC\tItem\tPrice',
    heads: ['NPC', 'Item'],
    extra: 'Price',
    unit: 'shop item',
  },
  source: {
    title: 'Add many items',
    hint: 'Paste one item per row, with a percent chance after it if you know one.',
    placeholder: 'Item\tChance',
    heads: ['Item'],
    extra: 'Chance',
    unit: 'item',
  },
};

function RowStatus({ row }: { row: PasteRow }) {
  if (row.status === 'ready')
    return (
      <Chip tone="ok" icon={Check}>
        Ready
      </Chip>
    );
  if (row.status === 'already') return <Chip tone="gold">Already listed</Chip>;
  return <span className="text-xs font-semibold text-[var(--danger)]">{row.problem}</span>;
}

/** What a ready row adds to the draft. */
function addRow(file: RulesFile, mode: PasteMode, r: PasteRow): RulesFile {
  const [a, b] = r.hits.map((h) => ({ id: h.id, name: h.name }));
  if (mode.kind === 'drops') return addLink(file, 'mobDrop', a!, b!);
  if (mode.kind === 'shop') return setShop(file, a!, b!, r.price);
  return addSourceItems(file, mode.sourceId, [
    { item: a!, ...(r.chance !== undefined ? { chance: r.chance } : {}) },
  ]);
}

/** Paste a table, check every row, then add the ones that are ready. */
export function PasteRowsDialog({
  mode: fixed,
  open,
  onClose,
}: {
  /** Leave out to let the author choose drops or shops */
  mode?: PasteMode;
  open: boolean;
  onClose: () => void;
}) {
  const [chosen, setChosen] = useState<'drops' | 'shop'>('drops');
  const mode: PasteMode = fixed ?? { kind: chosen };
  const copy = COPY[mode.kind];
  const [text, setText] = useState('');
  const [rows, setRows] = useState<PasteRow[] | null>(null);
  const [checking, setChecking] = useState(false);
  const change = useDraft((s) => s.change);
  const notify = useUi((s) => s.notify);
  const ready = (rows ?? []).filter((r) => r.status === 'ready');

  const check = async () => {
    setChecking(true);
    try {
      setRows(await getAdmin().resolveRows(mode.kind, text));
    } finally {
      setChecking(false);
    }
  };
  const add = () => {
    change((f) => ready.reduce((acc, r) => addRow(acc, mode, r), f));
    notify(`Added ${plural(ready.length, copy.unit)}`, true);
    setText('');
    setRows(null);
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-[680px]">
        <DialogHeader>
          <div className="flex flex-col gap-0.5">
            <DialogTitle>{copy.title}</DialogTitle>
            <DialogDescription>{copy.hint}</DialogDescription>
          </div>
        </DialogHeader>
        <DialogBody className="flex max-h-[60vh] flex-col gap-3 overflow-auto">
          {!fixed && (
            <Segmented
              size="sm"
              value={chosen}
              onChange={(v) => {
                setChosen(v as 'drops' | 'shop');
                setRows(null);
              }}
              options={[
                { value: 'drops', label: 'Mob drops' },
                { value: 'shop', label: 'Shops' },
              ]}
            />
          )}
          <TextArea
            mono
            rows={6}
            aria-label="Pasted table"
            placeholder={copy.placeholder}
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
                    {copy.heads.map((h) => (
                      <TableHead key={h}>{h}</TableHead>
                    ))}
                    {copy.extra && <TableHead>{copy.extra}</TableHead>}
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => (
                    <TableRow key={r.line}>
                      {copy.heads.map((h, i) => (
                        <TableCell key={h}>
                          {r.hits[i]?.name ?? (
                            <span className="text-muted-foreground">Line {r.line}</span>
                          )}
                        </TableCell>
                      ))}
                      {copy.extra && (
                        <TableCell>
                          {mode.kind === 'shop'
                            ? r.status === 'ready' && priceText(r.price)
                            : r.chance !== undefined && `${r.chance}%`}
                        </TableCell>
                      )}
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
              Add {plural(ready.length, copy.unit)}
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
