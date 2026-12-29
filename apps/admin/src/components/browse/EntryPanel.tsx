import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Eye,
  EyeOff,
  Lightbulb,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  TriangleAlert,
  X,
} from 'lucide-react';
import {
  Button,
  Callout,
  Chip,
  IconButton,
  InfoList,
  InfoRow,
  SectionHeader,
  TextField,
} from '@scrolled/design';
import {
  CONTENT_TYPE_DEFS,
  type ContentType,
  type Correction,
  type EntryDetail,
  type LinkCorrection,
} from '@scrolled/game-db/db/content';
import { getAdmin } from '@/lib/client';
import {
  addLink,
  choiceFor,
  removeCorrection,
  removeLink,
  setChoiceNote,
  setChoices,
  setValue,
} from '@/lib/edits';
import { whyText } from '@/lib/text';
import { useApplied } from '@/lib/useApplied';
import { useDraft } from '@/stores/draft';
import { useUi } from '@/stores/ui';
import type { LinkPickerState } from '@/components/browse/useLinkPicker';

type Value = string | number | null;

const ADD_LABEL: Record<ContentType, string> = {
  map: 'Add a map',
  mob: 'Add a mob',
  item: 'Add an item',
  equip: 'Add an equip',
  weapon: 'Add a weapon',
  npc: 'Add an NPC',
  quest: 'Add a quest',
};

const OTHER_TYPES: Record<LinkCorrection['link'], { from: ContentType[]; to: ContentType[] }> = {
  mobDrop: { from: ['mob'], to: ['item', 'equip'] },
  mobMap: { from: ['mob'], to: ['map'] },
  npcMap: { from: ['npc'], to: ['map'] },
};

function show(kind: string, v: Value): string {
  if (v == null || v === '') return '—';
  if (kind === 'bool') return v ? 'Yes' : 'No';
  if (typeof v === 'number') return v.toLocaleString();
  return String(v);
}

function parseInput(kind: string, text: string): Value {
  if (kind === 'number') {
    const n = Number(text);
    return text.trim() === '' || !Number.isFinite(n) ? null : n;
  }
  return text;
}

async function loadEntry(type: ContentType, id: number): Promise<EntryDetail | null> {
  const found = await getAdmin().entry(type, id);
  // Links name equips and weapons alike as equips.
  if (!found && type === 'equip') return getAdmin().entry('weapon', id);
  return found;
}

export function EntryPanel({
  type,
  id,
  picker,
}: {
  type: ContentType;
  id: number;
  picker: LinkPickerState;
}) {
  const applied = useApplied();
  const file = useDraft((s) => s.file);
  const change = useDraft((s) => s.change);
  const ui = useUi();
  const [edit, setEdit] = useState<{
    field: string;
    kind: string;
    text: string;
    note: string;
  } | null>(null);
  const q = useQuery({
    queryKey: ['entry', applied, type, id],
    queryFn: () => loadEntry(type, id),
    placeholderData: (prev) => (prev?.id === id ? prev : undefined),
  });
  const e = q.data;
  const close = () => ui.set({ entry: null });

  if (!e) {
    return (
      <aside className="border-muted bg-card w-[380px] flex-none overflow-auto border-l-[1.5px] p-5 max-[1240px]:w-[330px]">
        <div className="text-muted-foreground mt-10 text-center text-sm">
          {q.isFetching ? 'Loading…' : 'This entry isn’t in the dataset.'}
        </div>
      </aside>
    );
  }

  const def = CONTENT_TYPE_DEFS[e.type];
  const self = { id: e.id, name: e.name };
  const ruleName = (rid: string) => file.rules.find((r) => r.id === rid)?.name ?? rid;
  const choice = choiceFor(file, e.type, e.id);
  const valueFix = (field: string) =>
    file.corrections.find(
      (c): c is Extract<Correction, { kind: 'value' }> =>
        c.kind === 'value' && c.type === e.type && c.entity.id === e.id && c.field === field,
    );
  const linkFix = (
    link: LinkCorrection['link'],
    side: 'from' | 'to',
    other: number,
    op: 'add' | 'remove',
  ) =>
    file.corrections.find(
      (c): c is LinkCorrection =>
        c.kind === 'link' &&
        c.link === link &&
        c.op === op &&
        (side === 'from'
          ? c.from.id === e.id && c.to.id === other
          : c.to.id === e.id && c.from.id === other),
    );
  const removedLinks = (link: LinkCorrection['link'], side: 'from' | 'to') =>
    file.corrections.filter(
      (c): c is LinkCorrection =>
        c.kind === 'link' &&
        c.link === link &&
        c.op === 'remove' &&
        (side === 'from' ? c.from.id === e.id : c.to.id === e.id),
    );

  const decide = (decision: 'hide' | 'keep' | null) => {
    change((f) => setChoices(f, e.type, [self], decision));
    ui.notify(
      decision === 'hide'
        ? `Hid ${e.name}`
        : decision === 'keep'
          ? `Showing ${e.name}`
          : 'Removed your choice',
      true,
    );
  };
  const saveEdit = () => {
    if (!edit) return;
    const current = e.values.find((v) => v.field === edit.field)?.value ?? null;
    const to = parseInput(edit.kind, edit.text);
    change((f) =>
      setValue(f, e.type, self, edit.field, current, to, edit.note.trim() || undefined),
    );
    setEdit(null);
    ui.notify('Corrected', true);
  };
  const revert = (cid: string) => {
    change((f) => removeCorrection(f, cid));
    ui.notify('Reverted to the game files', true);
  };
  const go = (t: ContentType, oid: number) => ui.openEntry(t, oid);

  const nameValue = e.values.find((v) => v.field === 'name');
  const nameFix = valueFix('name');
  const editor = (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-1.5">
        <TextField
          size="sm"
          className="flex-1"
          autoFocus
          value={edit?.text ?? ''}
          onChange={(ev) => setEdit((s) => s && { ...s, text: ev.target.value })}
          onKeyDown={(ev) => {
            if (ev.key === 'Enter') saveEdit();
            if (ev.key === 'Escape') setEdit(null);
          }}
        />
        <Button size="sm" onClick={saveEdit}>
          Save
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setEdit(null)}>
          Cancel
        </Button>
      </div>
      <TextField
        size="sm"
        placeholder="How do you know? (optional)"
        value={edit?.note ?? ''}
        onChange={(ev) => setEdit((s) => s && { ...s, note: ev.target.value })}
      />
    </div>
  );

  return (
    <aside className="border-muted bg-card flex w-[380px] flex-none flex-col gap-3 overflow-auto border-l-[1.5px] p-5 max-[1240px]:w-[330px]">
      <div className="flex items-center gap-2">
        <span className="text-muted-foreground text-xs font-semibold">
          {def.label.replace(/s$/, '')} {e.id}
        </span>
        <span className="flex-1" />
        <IconButton icon={X} label="Close" variant="ghost" size={30} onClick={close} />
      </div>
      {edit?.field === 'name' ? (
        editor
      ) : (
        <div className="flex items-center gap-1">
          <h2 className="font-display text-xl font-bold leading-tight">{e.name}</h2>
          {nameValue?.correctable && !nameFix && (
            <IconButton
              icon={Pencil}
              label="Correct the name"
              variant="ghost"
              size={28}
              onClick={() => setEdit({ field: 'name', kind: 'text', text: e.name, note: '' })}
            />
          )}
        </div>
      )}
      {nameFix && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Chip tone="ok" icon={Pencil}>
            Name corrected
          </Chip>
          <span className="text-muted-foreground">was “{show('text', nameFix.from)}”</span>
          <Button size="sm" variant="ghost" icon={RotateCcw} onClick={() => revert(nameFix.id)}>
            Revert
          </Button>
        </div>
      )}
      <Callout tone={e.decision.hidden ? 'danger' : 'ok'} icon={e.decision.hidden ? EyeOff : Eye}>
        {whyText(e.type, e.decision, ruleName)}
      </Callout>
      {e.hiddenNeeds.length > 0 && (
        <Callout tone="warn" icon={TriangleAlert}>
          Needs{' '}
          {e.hiddenNeeds.map((n, i) => (
            <span key={n.id}>
              {i > 0 && ', '}
              <button
                type="button"
                className="sc-focus-ring font-semibold underline"
                onClick={() => go('quest', n.id)}
              >
                {n.name}
              </button>
            </span>
          ))}
          , which {e.hiddenNeeds.length > 1 ? 'are' : 'is'} hidden. This quest stays visible.
        </Callout>
      )}
      <div className="flex flex-wrap gap-1.5">
        {e.decision.hidden ? (
          <Button icon={Eye} onClick={() => decide('keep')}>
            Show it
          </Button>
        ) : (
          <Button variant="secondary" icon={EyeOff} onClick={() => decide('hide')}>
            Hide it
          </Button>
        )}
        {choice && (
          <Button variant="ghost" onClick={() => decide(null)}>
            Remove my choice
          </Button>
        )}
      </div>
      {choice?.decision === 'hide' && (
        <TextField
          size="sm"
          label="Reason visitors see"
          placeholder="Optional"
          value={choice.note ?? ''}
          onChange={(ev) =>
            change((f) => setChoiceNote(f, e.type, e.id, ev.target.value), `note:${e.type}:${e.id}`)
          }
        />
      )}

      <InfoList>
        {e.values
          .filter((v) => v.field !== 'name')
          .map((v) => {
            const fix = valueFix(v.field);
            const value =
              edit?.field === v.field ? (
                editor
              ) : (
                <span className="inline-flex flex-wrap items-center justify-end gap-1.5">
                  {show(v.kind, v.value)}
                  {fix && (
                    <>
                      <Chip tone="ok" icon={Pencil}>
                        corrected
                      </Chip>
                      <span className="text-muted-foreground text-xs font-medium">
                        was {show(v.kind, fix.from)}
                      </span>
                      <IconButton
                        icon={RotateCcw}
                        label="Revert"
                        variant="ghost"
                        size={26}
                        onClick={() => revert(fix.id)}
                      />
                    </>
                  )}
                  {v.correctable && !fix && (
                    <IconButton
                      icon={Pencil}
                      label="Correct"
                      variant="ghost"
                      size={26}
                      onClick={() =>
                        setEdit({
                          field: v.field,
                          kind: v.kind,
                          text: v.value == null ? '' : String(v.value),
                          note: '',
                        })
                      }
                    />
                  )}
                </span>
              );
            return (
              <InfoRow
                key={v.field}
                label={v.label[0]!.toUpperCase() + v.label.slice(1)}
                value={value}
              />
            );
          })}
      </InfoList>

      {e.links.map((sec) => {
        const link = sec.link;
        const side = sec.side;
        const removed = link && side ? removedLinks(link, side) : [];
        return (
          <section key={sec.key} className="flex flex-col gap-1">
            <SectionHeader title={sec.label} count={sec.rows.length} size="panel" level={3} />
            {sec.rows.slice(0, link ? undefined : 8).map((row) => {
              const added = link && side ? linkFix(link, side, row.id, 'add') : undefined;
              return (
                <div
                  key={`${row.type}:${row.id}`}
                  className="flex min-h-8 items-center gap-2 text-[13px]"
                >
                  <button
                    type="button"
                    className="sc-focus-ring truncate text-left font-semibold hover:underline"
                    onClick={() => go(row.type, row.id)}
                  >
                    {row.name}
                  </button>
                  {row.spawnUnknown && !added && (
                    <span className="text-muted-foreground text-xs">spawn point unknown</span>
                  )}
                  {added && (
                    <Chip tone="ok" icon={Pencil}>
                      Added by you
                    </Chip>
                  )}
                  <span className="flex-1" />
                  {link && side && added && (
                    <IconButton
                      icon={RotateCcw}
                      label="Revert"
                      variant="ghost"
                      size={26}
                      onClick={() => revert(added.id)}
                    />
                  )}
                  {link && side && !added && (
                    <IconButton
                      icon={X}
                      label="Remove"
                      variant="ghost"
                      size={26}
                      onClick={() => {
                        const other = { id: row.id, name: row.name };
                        change((f) =>
                          side === 'from'
                            ? removeLink(f, link, self, other)
                            : removeLink(f, link, other, self),
                        );
                        ui.notify(
                          'Removed. It stays listed, struck out, until you revert it.',
                          true,
                        );
                      }}
                    />
                  )}
                </div>
              );
            })}
            {!link && sec.rows.length > 8 && (
              <span className="text-muted-foreground text-xs">
                and {(sec.rows.length - 8).toLocaleString()} more
              </span>
            )}
            {removed.map((c) => {
              const other = side === 'from' ? c.to : c.from;
              return (
                <div key={c.id} className="flex min-h-8 items-center gap-2 text-[13px] opacity-75">
                  <s className="truncate">{other.name}</s>
                  <Chip tone="danger" icon={Minus}>
                    Removed by you
                  </Chip>
                  <span className="flex-1" />
                  <IconButton
                    icon={RotateCcw}
                    label="Revert"
                    variant="ghost"
                    size={26}
                    onClick={() => revert(c.id)}
                  />
                </div>
              );
            })}
            {link && side && (
              <div>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={Plus}
                  onClick={() => {
                    const types = OTHER_TYPES[link][side === 'from' ? 'to' : 'from'];
                    picker.open({
                      title: `${sec.label}: ${ADD_LABEL[types[0]!].toLowerCase()}`,
                      link,
                      types,
                      fixed: [self],
                      fixedSide: side,
                    });
                  }}
                >
                  {ADD_LABEL[OTHER_TYPES[link][side === 'from' ? 'to' : 'from'][0]!]}
                </Button>
              </div>
            )}
            {sec.key === 'droppedBy' && e.suggestions.length > 0 && (
              <Callout icon={Lightbulb}>
                <div className="flex flex-col gap-1.5">
                  {e.suggestions.slice(0, 3).map((s) => (
                    <span key={`${s.questId}:${s.mobId}`}>
                      “{s.questName}” asks you to kill <b>{s.mobName}</b>.{' '}
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          change((f) =>
                            addLink(f, 'mobDrop', { id: s.mobId, name: s.mobName }, self),
                          );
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
      })}
    </aside>
  );
}
