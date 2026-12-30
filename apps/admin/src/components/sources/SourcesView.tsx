import { Plus, Sparkles } from 'lucide-react';
import { Button, EmptyState, NavItem } from '@scrolled/design';
import { newSource, saveSource } from '@/lib/edits';
import { useDraft } from '@/stores/draft';
import { useUi } from '@/stores/ui';
import { EntryPanel } from '@/components/browse/EntryPanel';
import { LinkPicker } from '@/components/browse/LinkPicker';
import { useLinkPicker } from '@/components/browse/useLinkPicker';
import { SourceEditor } from '@/components/sources/SourceEditor';

/** Sources the author names for items the game files give no source for. */
export function SourcesView() {
  const file = useDraft((s) => s.file);
  const change = useDraft((s) => s.change);
  const ui = useUi();
  const picker = useLinkPicker();
  const sources = file.sources ?? [];
  const source = sources.find((s) => s.id === ui.sourceId);

  const create = () => {
    const s = newSource(`New source ${sources.length + 1}`);
    change((f) => saveSource(f, s));
    ui.set({ sourceId: s.id });
  };

  return (
    <>
      <aside className="border-muted flex w-[300px] flex-none flex-col gap-1 overflow-auto border-r-[1.5px] p-4">
        <Button fullWidth icon={Plus} onClick={create}>
          New source
        </Button>
        <p className="text-muted-foreground mx-2 mb-1 mt-3 text-xs">
          Name places items come from that the game files don’t describe, such as an event or a box.
        </p>
        {sources.map((s) => (
          <NavItem
            key={s.id}
            icon={Sparkles}
            label={s.name}
            active={s.id === ui.sourceId}
            trailing={
              <span className="text-muted-foreground text-xs font-semibold tabular-nums">
                {s.items.length}
              </span>
            }
            onClick={() => ui.set({ sourceId: s.id })}
          />
        ))}
      </aside>
      {source ? (
        <SourceEditor key={source.id} source={source} picker={picker} />
      ) : (
        <div className="flex-1 pt-16">
          <EmptyState
            icon={Sparkles}
            title={sources.length ? 'Pick a source' : 'No sources yet'}
            body="A source groups the items it gives. Each one shows on its items’ pages."
          />
        </div>
      )}
      {ui.entry && (
        <EntryPanel
          key={`${ui.entry.type}:${ui.entry.id}`}
          type={ui.entry.type}
          id={ui.entry.id}
          picker={picker}
        />
      )}
      <LinkPicker state={picker} />
    </>
  );
}
