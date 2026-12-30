import { useState } from 'react';
import { Pencil, Plus, X } from 'lucide-react';
import { Button, IconButton, SectionHeader } from '@scrolled/design';
import type { ContentType, EntryDetail } from '@scrolled/game-db/db/content';
import { removeShop, setShop } from '@/lib/edits';
import { useDraft } from '@/stores/draft';
import { useUi } from '@/stores/ui';
import type { LinkPickerState } from '@/components/browse/useLinkPicker';
import { PriceEditor } from '@/components/entry/PriceEditor';
import { priceText } from '@/lib/price';

/**
 * Shop rows from one end: what an NPC sells, or which NPCs sell an item.
 * The game files hold no shops, so every row here is the author's.
 */
export function ShopSection({ entry, picker }: { entry: EntryDetail; picker: LinkPickerState }) {
  const file = useDraft((s) => s.file);
  const change = useDraft((s) => s.change);
  const ui = useUi();
  const [editing, setEditing] = useState<string | null>(null);
  const isNpc = entry.type === 'npc';
  const self = { id: entry.id, name: entry.name };
  const rows = (file.shops ?? []).filter((s) =>
    isNpc ? s.npc.id === entry.id : s.item.id === entry.id,
  );
  const otherType: ContentType = isNpc ? 'item' : 'npc';

  const add = () =>
    picker.open({
      title: isNpc ? `Sells: add an item` : `Sold by: add an NPC`,
      link: 'mobDrop',
      types: isNpc ? ['item', 'equip'] : ['npc'],
      fixed: [self],
      fixedSide: 'from',
      onPick: (other, note) => {
        const [npc, item] = isNpc ? [self, other] : [other, self];
        change((f) => setShop(f, npc, item, undefined, note));
        const id =
          (useDraft.getState().file.shops ?? []).find(
            (s) => s.npc.id === npc.id && s.item.id === item.id,
          )?.id ?? null;
        setEditing(id);
      },
    });

  return (
    <section className="flex flex-col gap-1">
      <SectionHeader
        title={isNpc ? 'Sells' : 'Sold by'}
        count={rows.length}
        size="panel"
        level={3}
      />
      {rows.map((s) => {
        const other = isNpc ? s.item : s.npc;
        return (
          <div key={s.id} className="flex flex-col gap-1">
            <div className="flex min-h-8 items-center gap-2 text-[13px]">
              <Button
                variant="link"
                size="inline"
                className="truncate"
                onClick={() => ui.openEntry(otherType, other.id)}
              >
                {other.name}
              </Button>
              {editing !== s.id && (
                <button
                  type="button"
                  className="sc-focus-ring hover:bg-accent text-muted-foreground inline-flex items-center gap-1 rounded-md px-1 text-xs font-semibold"
                  aria-label={`Price of ${s.item.name} from ${s.npc.name}`}
                  onClick={() => setEditing(s.id)}
                >
                  {priceText(s.price)}
                  <Pencil className="h-3 w-3" />
                </button>
              )}
              <span className="flex-1" />
              <IconButton
                icon={X}
                label="Remove"
                variant="ghost"
                size={26}
                onClick={() => {
                  change((f) => removeShop(f, s.id));
                  ui.notify('Removed', true);
                }}
              />
            </div>
            {editing === s.id && (
              <PriceEditor
                price={s.price}
                onCancel={() => setEditing(null)}
                onSave={(price) => {
                  change((f) => setShop(f, s.npc, s.item, price));
                  setEditing(null);
                  ui.notify('Price set', true);
                }}
              />
            )}
          </div>
        );
      })}
      <div>
        <Button size="sm" variant="ghost" icon={Plus} onClick={add}>
          {isNpc ? 'Add an item' : 'Add an NPC'}
        </Button>
      </div>
    </section>
  );
}
