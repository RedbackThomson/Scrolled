import { useState } from 'react';
import type { LinkPickerState } from '@/components/browse/useLinkPicker';
import { useQuery } from '@tanstack/react-query';
import {
  CommandDialog,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
  TextField,
} from '@scrolled/design';
import { CONTENT_TYPE_DEFS } from '@scrolled/game-db/db/content';
import { getAdmin } from '@/lib/client';
import { addLink } from '@/lib/edits';
import { plural } from '@/lib/text';
import { useDraft } from '@/stores/draft';
import { useUi } from '@/stores/ui';

export function LinkPicker({ state }: { state: LinkPickerState }) {
  const r = state.request;
  const [q, setQ] = useState('');
  const [note, setNote] = useState('');
  const change = useDraft((s) => s.change);
  const notify = useUi((s) => s.notify);
  const results = useQuery({
    queryKey: ['pick', r?.types, q],
    queryFn: async () =>
      (await Promise.all(r!.types.map((t) => getAdmin().search(t, q.trim(), 8))))
        .flat()
        .slice(0, 12),
    enabled: !!r && q.trim().length > 0,
    placeholderData: (prev) => prev,
  });
  const close = () => {
    setQ('');
    setNote('');
    state.close();
  };
  const pick = (e: { id: number; name: string }) => {
    if (!r) return;
    change((f) =>
      r.fixed.reduce(
        (acc, x) =>
          r.fixedSide === 'from'
            ? addLink(acc, r.link, x, e, note.trim() || undefined)
            : addLink(acc, r.link, e, x, note.trim() || undefined),
        f,
      ),
    );
    notify(r.fixed.length > 1 ? `Added ${plural(r.fixed.length, 'link')}` : 'Added', true);
    close();
  };
  const many = r ? r.types.map((t) => CONTENT_TYPE_DEFS[t].many).join(' and ') : '';
  return (
    <CommandDialog
      open={!!r}
      onOpenChange={(o) => !o && close()}
      label={r?.title}
      shouldFilter={false}
    >
      <div className="px-[18px] pt-3 text-[15px] font-bold">{r?.title}</div>
      <CommandInput placeholder={`Search ${many}`} value={q} onValueChange={setQ} autoFocus />
      <CommandList>
        <CommandEmpty>{q.trim() ? 'No matches.' : 'Type to search.'}</CommandEmpty>
        {q.trim() &&
          (results.data ?? []).map((e) => (
            <CommandItem
              key={`${e.type}:${e.id}`}
              value={`${e.type}:${e.id}`}
              onSelect={() => pick(e)}
            >
              <span className="font-semibold">{e.name}</span>
              <span className="text-muted-foreground ml-2 font-mono text-[11px]">{e.id}</span>
            </CommandItem>
          ))}
      </CommandList>
      <div className="border-muted border-t-2 px-4 py-3">
        <TextField
          size="sm"
          placeholder="How do you know? (optional)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>
    </CommandDialog>
  );
}
