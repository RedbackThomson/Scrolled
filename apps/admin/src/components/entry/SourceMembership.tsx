import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { Button, ChoiceList, IconButton, SectionHeader } from '@scrolled/design';
import type { EntryDetail } from '@scrolled/game-db/db/content';
import { addSourceItems, newSource, removeSourceItem, saveSource } from '@/lib/edits';
import { useDraft } from '@/stores/draft';
import { useUi } from '@/stores/ui';

/** The named sources that give this item, with a way to add it to another. */
export function SourceMembership({ entry }: { entry: EntryDetail }) {
  const file = useDraft((s) => s.file);
  const change = useDraft((s) => s.change);
  const ui = useUi();
  const [adding, setAdding] = useState(false);
  const self = { id: entry.id, name: entry.name };
  const sources = file.sources ?? [];
  const mine = sources.filter((s) => s.items.some((i) => i.item.id === entry.id));

  const addTo = (key: string) => {
    const existing = sources.find((s) => s.id === key);
    if (existing) {
      change((f) => addSourceItems(f, existing.id, [{ item: self }]));
    } else {
      const created = { ...newSource(key), items: [{ item: self }] };
      change((f) => saveSource(f, created));
    }
    setAdding(false);
    ui.notify('Added to the source', true);
  };

  return (
    <section className="flex flex-col gap-1">
      <SectionHeader title="Sources you named" count={mine.length} size="panel" level={3} />
      {mine.map((s) => {
        const chance = s.items.find((i) => i.item.id === entry.id)?.chance ?? s.chance;
        return (
          <div key={s.id} className="flex min-h-8 items-center gap-2 text-[13px]">
            <Button
              variant="link"
              size="inline"
              className="truncate"
              onClick={() => ui.set({ tab: 'sources', sourceId: s.id })}
            >
              {s.name}
            </Button>
            {chance != null && (
              <span className="text-muted-foreground text-xs font-semibold">{chance}% chance</span>
            )}
            <span className="flex-1" />
            <IconButton
              icon={X}
              label={`Remove from ${s.name}`}
              variant="ghost"
              size={26}
              onClick={() => {
                change((f) => removeSourceItem(f, s.id, entry.id));
                ui.notify('Removed from the source', true);
              }}
            />
          </div>
        );
      })}
      {adding ? (
        <div className="flex flex-col gap-1.5">
          <ChoiceList
            label="Source"
            options={sources
              .filter((s) => !mine.includes(s))
              .map((s) => ({ value: s.id, label: s.name, hint: `${s.items.length}` }))}
            value={[]}
            onChange={(next) => next[0] && addTo(next[0])}
            allowNew
            emptyLabel="Pick a source, or type a name for a new one"
            placeholder="Search or name a source"
          />
          <div className="flex justify-end">
            <Button size="sm" variant="ghost" onClick={() => setAdding(false)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <div>
          <Button size="sm" variant="ghost" icon={Plus} onClick={() => setAdding(true)}>
            Add to a source
          </Button>
        </div>
      )}
    </section>
  );
}
