import { useState } from 'react';
import { Lightbulb, Minus, Pencil, Plus, RotateCcw, X } from 'lucide-react';
import { Button, Callout, Chip, IconButton, NumberField, SectionHeader } from '@scrolled/design';
import type {
  ContentType,
  EntryDetail,
  EntryLinks,
  LinkCorrection,
  LinkKind,
  ValueCorrection,
} from '@scrolled/game-db/db/content';
import { getAdmin } from '@/lib/client';
import { addLink, removeCorrection, removeLink, setLinkAmount, setValue } from '@/lib/edits';
import { useDraft } from '@/stores/draft';
import { useUi } from '@/stores/ui';
import type { LinkPickerState } from '@/components/browse/useLinkPicker';

type Entry = { id: number; name: string };

const ADD_LABEL: Record<ContentType, string> = {
  map: 'Add a map',
  mob: 'Add a mob',
  item: 'Add an item',
  equip: 'Add an equip',
  weapon: 'Add a weapon',
  npc: 'Add an NPC',
  quest: 'Add a quest',
};

/** The entry types on each end of a link. */
const LINK_ENDS: Record<LinkKind, { from: ContentType[]; to: ContentType[] }> = {
  mobDrop: { from: ['mob'], to: ['item', 'equip'] },
  mobMap: { from: ['mob'], to: ['map'] },
  npcMap: { from: ['npc'], to: ['map'] },
  questReward: { from: ['quest'], to: ['item', 'equip'] },
  questItem: { from: ['quest'], to: ['item', 'equip'] },
  questMob: { from: ['quest'], to: ['mob'] },
  questPre: { from: ['quest'], to: ['quest'] },
};

/** One list of linked entries that the author can add to, remove from and re-count. */
export function LinkSection({
  entry,
  sec,
  picker,
}: {
  entry: EntryDetail;
  sec: EntryLinks;
  picker: LinkPickerState;
}) {
  const file = useDraft((s) => s.file);
  const change = useDraft((s) => s.change);
  const ui = useUi();
  const [amountEdit, setAmountEdit] = useState<{ id: number; value: number | null | undefined }>();
  const [showAll, setShowAll] = useState(false);
  // Rows the author added stay in view so their revert buttons are easy to find.
  const SHORT = 8;
  const shown =
    showAll || sec.rows.length <= SHORT + 2
      ? sec.rows
      : sec.rows.filter((r, i) => i < SHORT || r.origin);
  const self = { id: entry.id, name: entry.name };
  const { link, side, refField } = sec;
  const editable = !!(link && side) || !!refField;
  const go = (t: ContentType, id: number) => ui.openEntry(t, id);
  const revert = (cid: string) => {
    change((f) => removeCorrection(f, cid));
    ui.notify('Reverted to the game files', true);
  };
  const ends = (other: Entry): [Entry, Entry] => (side === 'from' ? [self, other] : [other, self]);

  const linkFix = (other: number, op: 'add' | 'remove') =>
    file.corrections.find(
      (c): c is LinkCorrection =>
        c.kind === 'link' &&
        c.link === link &&
        c.op === op &&
        (side === 'from'
          ? c.from.id === entry.id && c.to.id === other
          : c.to.id === entry.id && c.from.id === other),
    );
  const refFix = (questId: number) =>
    file.corrections.find(
      (c): c is ValueCorrection =>
        c.kind === 'value' && c.type === 'quest' && c.entity.id === questId && c.field === refField,
    );
  const removed: { id: string; other: Entry }[] = link
    ? file.corrections
        .filter(
          (c): c is LinkCorrection =>
            c.kind === 'link' &&
            c.link === link &&
            c.op === 'remove' &&
            (side === 'from' ? c.from.id === entry.id : c.to.id === entry.id),
        )
        .map((c) => ({ id: c.id, other: side === 'from' ? c.to : c.from }))
    : refField
      ? file.corrections
          .filter(
            (c): c is ValueCorrection =>
              c.kind === 'value' &&
              c.type === 'quest' &&
              c.field === refField &&
              c.from === entry.id &&
              c.to !== entry.id,
          )
          .map((c) => ({ id: c.id, other: c.entity }))
      : [];

  const removeRow = (row: Entry) => {
    if (refField) {
      change((f) => setValue(f, 'quest', row, refField, entry.id, null));
    } else if (link) {
      const [from, to] = ends(row);
      change((f) => removeLink(f, link, from, to));
    }
    ui.notify('Removed. It stays listed, struck out, until you revert it.', true);
  };

  const openPicker = () => {
    const types = refField
      ? (['quest'] as ContentType[])
      : LINK_ENDS[link!][side === 'from' ? 'to' : 'from'];
    picker.open({
      title: `${sec.label}: ${ADD_LABEL[types[0]!].toLowerCase()}`,
      link: link ?? 'questPre',
      types,
      fixed: [self],
      fixedSide: side ?? 'to',
      amounts: sec.amounts,
      onPick: refField
        ? async (quest, note) => {
            const current = (await getAdmin().entry('quest', quest.id))?.fields.find(
              (f) => f.id === refField,
            )?.value;
            change((f) => setValue(f, 'quest', quest, refField, current ?? null, entry.id, note));
            ui.notify('Added', true);
          }
        : undefined,
    });
  };

  const saveAmount = (row: Entry) => {
    if (!link || amountEdit?.value == null) return;
    const [from, to] = ends(row);
    change((f) => setLinkAmount(f, link, from, to, amountEdit.value!));
    setAmountEdit(undefined);
    ui.notify('Amount set', true);
  };

  return (
    <section className="flex flex-col gap-1">
      <SectionHeader title={sec.label} count={sec.rows.length} size="panel" level={3} />
      {shown.map((row) => {
        const added = link ? linkFix(row.id, 'add') : refField ? refFix(row.id) : undefined;
        const editingAmount = amountEdit?.id === row.id;
        return (
          <div
            key={`${row.type}:${row.id}`}
            className="flex min-h-8 items-center gap-2 text-[13px]"
          >
            <Button
              variant="link"
              size="inline"
              className="truncate"
              onClick={() => go(row.type, row.id)}
            >
              {row.name}
            </Button>
            {sec.amounts && !editingAmount && (
              <button
                type="button"
                className="sc-focus-ring hover:bg-accent text-muted-foreground inline-flex items-center gap-1 rounded-md px-1 text-xs font-semibold"
                aria-label={`How many of ${row.name}`}
                onClick={() => setAmountEdit({ id: row.id, value: row.amount ?? null })}
              >
                {row.amount == null ? 'Amount not set' : `Amount ${row.amount.toLocaleString()}`}
                <Pencil className="h-3 w-3" />
              </button>
            )}
            {editingAmount && (
              <span className="flex items-center gap-1">
                <NumberField
                  size="sm"
                  className="w-[90px]"
                  autoFocus
                  aria-label={`How many of ${row.name}`}
                  value={row.amount ?? null}
                  min={1}
                  max={1_000_000_000}
                  onChange={(value) => setAmountEdit({ id: row.id, value })}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') saveAmount(row);
                    if (e.key === 'Escape') setAmountEdit(undefined);
                  }}
                />
                <Button
                  size="sm"
                  onClick={() => saveAmount(row)}
                  disabled={amountEdit.value == null}
                >
                  Save
                </Button>
              </span>
            )}
            {row.spawnUnknown && !added && (
              <span className="text-muted-foreground text-xs">spawn point unknown</span>
            )}
            {added && (
              <Chip tone="ok" icon={Pencil}>
                {row.origin === 'changed' ? 'Changed by you' : 'Added by you'}
              </Chip>
            )}
            <span className="flex-1" />
            {editable && added && (
              <IconButton
                icon={RotateCcw}
                label="Revert"
                variant="ghost"
                size={26}
                onClick={() => revert(added.id)}
              />
            )}
            {editable && !added && (
              <IconButton
                icon={X}
                label="Remove"
                variant="ghost"
                size={26}
                onClick={() => removeRow(row)}
              />
            )}
          </div>
        );
      })}
      {shown.length < sec.rows.length && (
        <div>
          <Button variant="link" size="inline" onClick={() => setShowAll(true)}>
            Show all {sec.rows.length.toLocaleString()}
          </Button>
        </div>
      )}
      {removed.map((r) => (
        <div key={r.id} className="flex min-h-8 items-center gap-2 text-[13px] opacity-75">
          <s className="truncate">{r.other.name}</s>
          <Chip tone="danger" icon={Minus}>
            Removed by you
          </Chip>
          <span className="flex-1" />
          <IconButton
            icon={RotateCcw}
            label="Revert"
            variant="ghost"
            size={26}
            onClick={() => revert(r.id)}
          />
        </div>
      ))}
      {editable && (
        <div>
          <Button size="sm" variant="ghost" icon={Plus} onClick={openPicker}>
            {refField
              ? ADD_LABEL.quest
              : ADD_LABEL[LINK_ENDS[link!][side === 'from' ? 'to' : 'from'][0]!]}
          </Button>
        </div>
      )}
      {sec.key === 'droppedBy' && entry.suggestions.length > 0 && (
        <Callout icon={Lightbulb}>
          <div className="flex flex-col gap-1.5">
            {entry.suggestions.slice(0, 3).map((s) => (
              <span key={`${s.questId}:${s.mobId}`}>
                “{s.questName}” asks you to defeat <b>{s.mobName}</b>.{' '}
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    change((f) => addLink(f, 'mobDrop', { id: s.mobId, name: s.mobName }, self));
                    ui.notify('Added', true);
                  }}
                >
                  Add as a source
                </Button>
              </span>
            ))}
            <span className="text-muted-foreground text-xs">
              A suggestion only. Nothing is added unless you choose it.
            </span>
          </div>
        </Callout>
      )}
    </section>
  );
}
