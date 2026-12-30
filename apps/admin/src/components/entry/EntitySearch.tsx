import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChoiceList } from '@scrolled/design';
import { CONTENT_TYPE_DEFS, type ContentType } from '@scrolled/game-db/db/content';
import { getAdmin } from '@/lib/client';

export interface PickedEntry {
  id: number;
  name: string;
  type: ContentType;
}

/** Picks one entry by searching its name or id, for references and prices. */
export function EntitySearch({
  label,
  types,
  value,
  onChange,
}: {
  label: string;
  types: ContentType[];
  value: { id: number; name: string } | null;
  onChange: (next: PickedEntry | null) => void;
}) {
  const [q, setQ] = useState('');
  const results = useQuery({
    queryKey: ['entitySearch', types, q],
    queryFn: async () =>
      (await Promise.all(types.map((t) => getAdmin().search(t, q.trim(), 10)))).flat().slice(0, 14),
    enabled: q.trim().length > 0,
    placeholderData: (prev) => prev,
  });
  const hits = q.trim() ? (results.data ?? []) : [];
  return (
    <ChoiceList
      label={label}
      options={hits.map((r) => ({ value: `${r.type}:${r.id}`, label: r.name, hint: String(r.id) }))}
      value={value ? [`${types[0]}:${value.id}`] : []}
      onChange={(next) => {
        const key = next.find((k) => k !== `${types[0]}:${value?.id}`) ?? next[0];
        const hit = hits.find((r) => `${r.type}:${r.id}` === key);
        onChange(hit ? { id: hit.id, name: hit.name, type: hit.type } : null);
      }}
      query={q}
      onQueryChange={setQ}
      labelFor={() => value?.name ?? ''}
      placeholder={`Search ${types.map((t) => CONTENT_TYPE_DEFS[t].many).join(' and ')}`}
    />
  );
}
