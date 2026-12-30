import { useState } from 'react';
import { ClipboardPaste, Plus, Trash2, X } from 'lucide-react';
import {
  Button,
  IconButton,
  NumberField,
  Panel,
  SectionHeader,
  TextArea,
  TextField,
} from '@scrolled/design';
import type { NamedSource } from '@scrolled/game-db/db/content';
import { addSourceItems, removeSource, removeSourceItem, saveSource } from '@/lib/edits';
import { plural } from '@/lib/text';
import { useDraft } from '@/stores/draft';
import { useUi } from '@/stores/ui';
import type { LinkPickerState } from '@/components/browse/useLinkPicker';
import { EntitySearch } from '@/components/entry/EntitySearch';
import { PasteRowsDialog } from '@/components/save/PasteRowsDialog';

/** Edits one named source: its details and the items it gives. */
export function SourceEditor({ source, picker }: { source: NamedSource; picker: LinkPickerState }) {
  const change = useDraft((s) => s.change);
  const ui = useUi();
  const [pasting, setPasting] = useState(false);
  const save = (next: Partial<NamedSource>, coalesce?: string) =>
    change((f) => saveSource(f, { ...source, ...next }), coalesce);
  const strip = <K extends keyof NamedSource>(key: K, value: NamedSource[K] | null) => {
    const { [key]: _old, ...rest } = source;
    change((f) => saveSource(f, (value == null ? rest : { ...rest, [key]: value }) as NamedSource));
  };
  return (
    <div className="min-w-0 flex-1 overflow-auto px-6 py-5">
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <TextField
            className="min-w-0 flex-1"
            inputClassName="font-display text-lg font-semibold"
            aria-label="Source name"
            value={source.name}
            error={source.name.trim() ? undefined : 'Give the source a name'}
            onChange={(e) => save({ name: e.target.value }, `source-name:${source.id}`)}
          />
          <Button
            size="sm"
            variant="ghost"
            icon={Trash2}
            onClick={() => {
              change((f) => removeSource(f, source.id));
              ui.set({ sourceId: null });
              ui.notify(`Deleted “${source.name}”`, true);
            }}
          >
            Delete
          </Button>
        </div>
        <Panel variant="rim" padding={16} gap={12}>
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1">
              <span className="text-muted-foreground text-xs font-semibold">NPC (optional)</span>
              <EntitySearch
                label="NPC"
                types={['npc']}
                value={source.npc ?? null}
                onChange={(e) => strip('npc', e ? { id: e.id, name: e.name } : null)}
              />
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-muted-foreground text-xs font-semibold">Map (optional)</span>
              <EntitySearch
                label="Map"
                types={['map']}
                value={source.map ?? null}
                onChange={(e) => strip('map', e ? { id: e.id, name: e.name } : null)}
              />
            </div>
          </div>
          <NumberField
            size="sm"
            label="Chance for each item, in percent (optional)"
            value={source.chance ?? null}
            min={0}
            max={100}
            decimal
            clearable
            unit="%"
            onChange={(v) => v !== undefined && strip('chance', v)}
          />
          <TextArea
            label="Note (optional)"
            rows={2}
            value={source.note ?? ''}
            onChange={(e) =>
              change(
                (f) => saveSource(f, { ...source, note: e.target.value || undefined }),
                `source-note:${source.id}`,
              )
            }
          />
        </Panel>
        <SectionHeader title="Items it gives" count={source.items.length} size="panel" level={3} />
        {source.items.map((it) => (
          <div key={it.item.id} className="flex min-h-8 items-center gap-2 text-[13px]">
            <Button
              variant="link"
              size="inline"
              className="truncate"
              onClick={() => ui.set({ entry: { type: 'item', id: it.item.id } })}
            >
              {it.item.name}
            </Button>
            <NumberField
              size="sm"
              className="w-[130px]"
              aria-label={`Chance for ${it.item.name}`}
              placeholder={source.chance != null ? `${source.chance}` : 'Chance'}
              value={it.chance ?? null}
              min={0}
              max={100}
              decimal
              unit="%"
              onChange={(v) => {
                if (v === undefined) return;
                const items = source.items.map((x) =>
                  x.item.id === it.item.id
                    ? v == null
                      ? { item: x.item }
                      : { item: x.item, chance: v }
                    : x,
                );
                save({ items }, `source-chance:${source.id}:${it.item.id}`);
              }}
            />
            <span className="flex-1" />
            <IconButton
              icon={X}
              label={`Remove ${it.item.name}`}
              variant="ghost"
              size={26}
              onClick={() => change((f) => removeSourceItem(f, source.id, it.item.id))}
            />
          </div>
        ))}
        <div className="flex gap-1.5">
          <Button
            size="sm"
            variant="ghost"
            icon={Plus}
            onClick={() =>
              picker.open({
                title: `${source.name}: add an item`,
                link: 'mobDrop',
                types: ['item', 'equip'],
                fixed: [],
                fixedSide: 'from',
                onPick: (item) => {
                  change((f) => addSourceItems(f, source.id, [{ item }]));
                  ui.notify('Added', true);
                },
              })
            }
          >
            Add an item
          </Button>
          <Button size="sm" variant="ghost" icon={ClipboardPaste} onClick={() => setPasting(true)}>
            Paste items
          </Button>
        </div>
        <PasteRowsDialog
          mode={{ kind: 'source', sourceId: source.id }}
          open={pasting}
          onClose={() => setPasting(false)}
        />
        <p className="text-muted-foreground text-xs">
          {plural(source.items.length, 'item')} show this source on their pages.
        </p>
      </div>
    </div>
  );
}
