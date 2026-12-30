import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Eye, EyeOff, TriangleAlert, X } from 'lucide-react';
import {
  Button,
  Callout,
  EditableField,
  IconButton,
  InfoList,
  SectionHeader,
  TextField,
} from '@scrolled/design';
import {
  CONTENT_TYPE_DEFS,
  EDIT_GROUP_ORDER,
  type ContentType,
  type EntryDetail,
  type ValueCorrection,
} from '@scrolled/game-db/db/content';
import { getAdmin } from '@/lib/client';
import { choiceFor, removeCorrection, setChoiceNote, setChoices, setValue } from '@/lib/edits';
import { cap } from '@/lib/fieldDisplay';
import { whyText } from '@/lib/text';
import { useApplied } from '@/lib/useApplied';
import { useDraft } from '@/stores/draft';
import { useUi } from '@/stores/ui';
import { FieldRow, type FieldEdit } from '@/components/entry/FieldRow';
import { LinkSection } from '@/components/entry/LinkSection';
import { ShopSection } from '@/components/entry/ShopSection';
import { SourceMembership } from '@/components/entry/SourceMembership';
import type { LinkPickerState } from '@/components/browse/useLinkPicker';

/** Links that say where an item comes from, shown together with shops and named sources. */
const SOURCE_KEYS = new Set(['droppedBy', 'rewardedBy']);

async function loadEntry(type: ContentType, id: number): Promise<EntryDetail | null> {
  const found = await getAdmin().entry(type, id);
  if (found) return found;
  // Links name equips and weapons alike as equips, and shops and sources don't know the kind.
  const others: ContentType[] =
    type === 'equip' ? ['weapon'] : type === 'item' ? ['equip', 'weapon'] : [];
  for (const t of others) {
    const hit = await getAdmin().entry(t, id);
    if (hit) return hit;
  }
  return null;
}

function factValue(kind: string, v: string | number | null): string {
  if (v == null || v === '') return 'None';
  if (kind === 'bool') return v ? 'Yes' : 'No';
  if (typeof v === 'number') return Number.isInteger(v) ? v.toLocaleString() : v.toFixed(2);
  return String(v);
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
  const [edit, setEdit] = useState<FieldEdit | null>(null);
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
      (c): c is ValueCorrection =>
        c.kind === 'value' && c.type === e.type && c.entity.id === e.id && c.field === field,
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
    if (!edit || edit.value === undefined) return;
    const field = e.fields.find((f) => f.id === edit.field)!;
    change((f) =>
      setValue(
        f,
        e.type,
        self,
        edit.field,
        field.value,
        edit.value!,
        edit.note.trim() || undefined,
        field.shown !== undefined,
      ),
    );
    setEdit(null);
    ui.notify('Corrected', true);
  };
  const revert = (cid: string) => {
    change((f) => removeCorrection(f, cid));
    ui.notify('Reverted to the game files', true);
  };
  const go = (t: ContentType, oid: number) => ui.openEntry(t, oid);

  const isItem = e.type === 'item' || e.type === 'equip' || e.type === 'weapon';
  const groups = EDIT_GROUP_ORDER.map((g) => ({
    group: g,
    fields: e.fields.filter((f) => f.group === g),
  })).filter((g) => g.fields.length > 0);

  return (
    <aside className="border-muted bg-card flex w-[380px] flex-none flex-col gap-3 overflow-auto border-l-[1.5px] p-5 max-[1240px]:w-[330px]">
      <div className="flex items-center gap-2">
        <span className="text-muted-foreground text-xs font-semibold">
          {cap(def.one)} {e.id}
        </span>
        <span className="flex-1" />
        <IconButton icon={X} label="Close" variant="ghost" size={30} onClick={close} />
      </div>
      <h2 className="font-display text-xl font-bold leading-tight">{e.name || 'No name'}</h2>
      <Callout tone={e.decision.hidden ? 'danger' : 'ok'} icon={e.decision.hidden ? EyeOff : Eye}>
        {whyText(e.type, e.decision, ruleName)}
      </Callout>
      {e.hiddenNeeds.length > 0 && (
        <Callout tone="warn" icon={TriangleAlert}>
          Needs{' '}
          {e.hiddenNeeds.map((n, i) => (
            <span key={n.id}>
              {i > 0 && ', '}
              <Button variant="link" size="inline" onClick={() => go('quest', n.id)}>
                {n.name}
              </Button>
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

      {groups.map(({ group, fields }) => (
        <section key={group} className="flex flex-col">
          <SectionHeader title={group} size="panel" level={3} />
          <InfoList>
            {fields.map((f) => (
              <FieldRow
                key={f.id}
                type={e.type}
                field={f}
                fix={valueFix(f.id)}
                edit={edit}
                onEdit={() => setEdit({ field: f.id, value: f.shown ?? f.value, note: '' })}
                onChange={setEdit}
                onSave={saveEdit}
                onCancel={() => setEdit(null)}
                onRevert={revert}
              />
            ))}
          </InfoList>
        </section>
      ))}

      {isItem && (
        <div className="border-muted flex flex-col gap-3 rounded-2xl border-2 p-3">
          <h3 className="font-display text-base font-bold">Where it comes from</h3>
          {e.links
            .filter((sec) => SOURCE_KEYS.has(sec.key))
            .map((sec) => (
              <LinkSection key={sec.key} entry={e} sec={sec} picker={picker} />
            ))}
          <ShopSection entry={e} picker={picker} />
          <SourceMembership entry={e} />
        </div>
      )}
      {e.links
        .filter((sec) => !isItem || !SOURCE_KEYS.has(sec.key))
        .map((sec) => (
          <LinkSection key={sec.key} entry={e} sec={sec} picker={picker} />
        ))}
      {e.type === 'npc' && <ShopSection entry={e} picker={picker} />}

      {e.facts.length > 0 && (
        <section className="flex flex-col">
          <SectionHeader title="Worked out from other data" size="panel" level={3} />
          <p className="text-muted-foreground mb-1 text-xs">
            These follow from the values and lists above, so they change when those do.
          </p>
          <InfoList>
            {e.facts.map((f) => (
              <EditableField
                key={f.field}
                label={cap(f.label)}
                value={factValue(f.kind, f.value)}
                readOnly
                editing={false}
                onEdit={() => {}}
                onSave={() => {}}
                onCancel={() => {}}
              />
            ))}
          </InfoList>
        </section>
      )}
    </aside>
  );
}
