import { Sparkles, Store, X } from 'lucide-react';
import { Button, IconButton, ListCard, SectionHeader } from '@scrolled/design';
import { removeShop } from '@/lib/edits';
import { priceText } from '@/lib/price';
import { plural } from '@/lib/text';
import { useDraft } from '@/stores/draft';
import { useUi } from '@/stores/ui';

/** Shops and named sources in the draft, so the author sees everything the file will add. */
export function SourceList() {
  const file = useDraft((s) => s.file);
  const change = useDraft((s) => s.change);
  const ui = useUi();
  const shops = file.shops ?? [];
  const sources = file.sources ?? [];
  if (shops.length === 0 && sources.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <SectionHeader title="Shops" icon={Store} count={shops.length} size="panel" level={2} />
      {shops.map((s) => (
        <ListCard key={s.id}>
          <div className="flex items-center gap-2 text-sm">
            <Button variant="link" size="inline" onClick={() => ui.openEntry('npc', s.npc.id)}>
              {s.npc.name}
            </Button>
            <span>sells</span>
            <Button variant="link" size="inline" onClick={() => ui.openEntry('item', s.item.id)}>
              {s.item.name}
            </Button>
            <span className="text-muted-foreground text-xs font-semibold">
              {priceText(s.price)}
            </span>
            <span className="flex-1" />
            <IconButton
              icon={X}
              label="Remove"
              variant="ghost"
              size={26}
              onClick={() => change((f) => removeShop(f, s.id))}
            />
          </div>
        </ListCard>
      ))}
      <SectionHeader
        title="Sources you named"
        icon={Sparkles}
        count={sources.length}
        size="panel"
        level={2}
      />
      {sources.map((s) => (
        <ListCard key={s.id}>
          <div className="flex items-center gap-2 text-sm">
            <Button
              variant="link"
              size="inline"
              onClick={() => ui.set({ tab: 'sources', sourceId: s.id })}
            >
              {s.name}
            </Button>
            <span className="text-muted-foreground text-xs font-semibold">
              {plural(s.items.length, 'item')}
            </span>
          </div>
        </ListCard>
      ))}
    </section>
  );
}
