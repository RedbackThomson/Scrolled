import { useMemo } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { Eye, EyeOff, Lightbulb, Map as MapIcon, Search, Sparkles } from 'lucide-react';
import {
  Button,
  Checkbox,
  Chip,
  EmptyState,
  Pagination,
  Segmented,
  Select,
  SelectionDock,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TextField,
} from '@scrolled/design';
import {
  BROWSE_COLUMNS,
  CONTENT_TYPE_DEFS,
  CONTENT_TYPES,
  type BrowseQuery,
  type BrowseRow,
  type ContentRule,
  type ContentType,
} from '@scrolled/game-db/db/content';
import { getAdmin } from '@/lib/client';
import { setChoices, updateRule } from '@/lib/edits';
import { newId, plural } from '@/lib/text';
import { useApplied } from '@/lib/useApplied';
import { useDraft } from '@/stores/draft';
import { useUi } from '@/stores/ui';
import { AddConditionSelect, ConditionList } from '@/components/conditions/ConditionList';
import { EntryPanel } from '@/components/browse/EntryPanel';
import { LinkPicker } from '@/components/browse/LinkPicker';
import { useLinkPicker } from '@/components/browse/useLinkPicker';

const PAGE = 50;

/** Starting points for finding gaps worth filling. */
const GAPS: { label: string; type: ContentType; filters: BrowseQuery['conditions'] }[] = [
  {
    label: 'Quest items nothing drops',
    type: 'item',
    filters: [
      { field: 'questItem', op: 'yes' },
      { field: 'neededBy', op: 'gte', value: 1 },
      { field: 'knownSource', op: 'no' },
    ],
  },
  { label: 'Mobs on no map', type: 'mob', filters: [{ field: 'maps', op: 'eq', value: 0 }] },
  { label: 'NPCs with no name', type: 'npc', filters: [{ field: 'placeholder', op: 'yes' }] },
];

function StatusChip({ row }: { row: BrowseRow }) {
  const d = row.decision;
  if (d.hidden)
    return (
      <Chip tone="danger" icon={EyeOff}>
        {d.by === 'choice' ? 'Hidden by you' : 'Hidden by rule'}
      </Chip>
    );
  if (d.by === 'choice' && d.overrides.length)
    return (
      <Chip tone="ok" icon={Eye}>
        Kept by you
      </Chip>
    );
  if (d.by === 'keepRule')
    return (
      <Chip tone="ok" icon={Eye}>
        Kept by rule
      </Chip>
    );
  if (row.needsHidden) return <Chip tone="gold">Needs a hidden quest</Chip>;
  return <span className="text-muted-foreground text-xs font-semibold">Visible</span>;
}

export function BrowseView() {
  const applied = useApplied();
  const ui = useUi();
  const change = useDraft((s) => s.change);
  const picker = useLinkPicker();
  const query: BrowseQuery = {
    type: ui.type,
    search: ui.search,
    conditions: ui.filters,
    status: ui.status,
    sort: ui.sort ?? undefined,
    offset: ui.page * PAGE,
    limit: PAGE,
  };
  const list = useQuery({
    queryKey: ['browse', applied, query],
    queryFn: () => getAdmin().browse(query),
    enabled: applied >= 0,
    placeholderData: (prev) => prev,
  });
  const counts = useQueries({
    queries: CONTENT_TYPES.map((type) => ({
      queryKey: ['type-count', type],
      queryFn: () =>
        getAdmin()
          .browse({ type, limit: 1 })
          .then((r) => r.total),
      enabled: applied >= 0,
    })),
  });
  const rows = list.data?.rows ?? [];
  const total = list.data?.total ?? 0;
  const def = CONTENT_TYPE_DEFS[ui.type];
  const filtering = !!ui.search.trim() || ui.filters.length > 0;
  const allOnPage = rows.length > 0 && rows.every((r) => ui.selected.has(r.id));
  const cols = BROWSE_COLUMNS[ui.type];
  // The entry panel takes the room the extra columns would need on small screens.
  const narrow = ui.entry ? ' max-[1280px]:hidden' : '';

  const selectedEntries = async (): Promise<{ id: number; name: string }[]> =>
    getAdmin().names(ui.type, [...ui.selected]);

  const decide = async (
    decision: 'hide' | 'keep' | null,
    entries: { id: number; name: string }[],
  ) => {
    change((f) => setChoices(f, ui.type, entries, decision));
    ui.set({ selected: new Set() });
    const n = plural(entries.length, def.one, def.many);
    ui.notify(
      decision === 'hide'
        ? `Hid ${n}`
        : decision === 'keep'
          ? `Kept ${n} visible`
          : 'Removed your choice',
      true,
    );
  };

  const hideMatching = async () => {
    const ids = await getAdmin().browseIds({ ...query, offset: 0, limit: undefined });
    await decide('hide', await getAdmin().names(ui.type, ids));
  };

  const toRule = async () => {
    const conditions = [...ui.filters];
    if (ui.search.trim())
      conditions.unshift({ field: 'name', op: 'contains', value: ui.search.trim() });
    const rule: ContentRule = {
      id: newId('r'),
      name: `Hide ${def.many} like this`,
      enabled: true,
      action: 'hide',
      type: ui.type,
      match: 'all',
      conditions,
    };
    change((f) => updateRule(f, rule));
    ui.set({ tab: 'rules', ruleId: rule.id });
    const view = await getAdmin().ruleView(rule, { limit: 1 });
    ui.notify(
      `Made a rule from your filters. It hides ${plural(view.count, def.one, def.many)}.`,
      true,
    );
  };

  const sortBy = (field: string) => {
    const cur = ui.sort;
    ui.set({
      sort:
        cur?.field === field
          ? cur.dir === 'asc'
            ? { field, dir: 'desc' }
            : null
          : { field, dir: 'asc' },
      page: 0,
    });
  };

  const typeOptions = useMemo(
    () =>
      CONTENT_TYPES.map((t, i) => ({
        value: t,
        label: `${CONTENT_TYPE_DEFS[t].label}${counts[i]?.data != null ? ` ${counts[i]!.data!.toLocaleString()}` : ''}`,
      })),
    [counts],
  );

  return (
    <>
      <section className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <div className="flex flex-col gap-2 px-5 pb-2 pt-4">
          <div>
            <Segmented
              value={ui.type}
              onChange={(v) => ui.setType(v as ContentType)}
              options={typeOptions}
              size="sm"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <TextField
              className="min-w-[260px] flex-1"
              icon={Search}
              placeholder={`Search ${def.many} by name or ID`}
              value={ui.search}
              onChange={(e) => ui.set({ search: e.target.value, page: 0 })}
            />
            <AddConditionSelect
              type={ui.type}
              label="Filter"
              onAdd={(c) => ui.set({ filters: [...ui.filters, c], page: 0 })}
            />
            <Select
              size="sm"
              className="w-[190px]"
              value=""
              aria-label="Missing information"
              onChange={(e) => {
                const g = GAPS[Number(e.target.value)];
                if (!g) return;
                ui.setType(g.type);
                ui.set({ filters: g.filters ?? [] });
              }}
            >
              <option value="">Missing information…</option>
              {GAPS.map((g, i) => (
                <option key={g.label} value={i}>
                  {g.label}
                </option>
              ))}
            </Select>
            <Segmented
              size="sm"
              value={ui.status}
              onChange={(v) => ui.set({ status: v as typeof ui.status, page: 0 })}
              options={[
                { value: 'all', label: 'All' },
                { value: 'visible', label: 'Visible' },
                { value: 'hidden', label: 'Hidden' },
              ]}
            />
          </div>
          {ui.filters.length > 0 && (
            <ConditionList
              type={ui.type}
              match="all"
              items={ui.filters}
              onChange={(filters) => ui.set({ filters, page: 0 })}
            />
          )}
          {ui.selected.size === 0 && filtering && total > 0 && (
            <div className="border-primary/30 bg-primary/5 flex items-center gap-2 rounded-xl border-2 px-3 py-2">
              <span className="text-sm">
                <b>{total.toLocaleString()}</b> {total === 1 ? def.one : def.many} match.
              </span>
              <span className="flex-1" />
              <Button
                size="sm"
                variant="secondary"
                icon={EyeOff}
                onClick={() => void hideMatching()}
              >
                Hide these {total.toLocaleString()}
              </Button>
              <Button size="sm" variant="primary" icon={Sparkles} onClick={() => void toRule()}>
                Always hide {def.many} like this
              </Button>
            </div>
          )}
        </div>
        <div className="min-h-0 flex-1 overflow-auto px-5 pb-4">
          {rows.length === 0 && !list.isFetching ? (
            <EmptyState icon={Lightbulb} title={`No ${def.many} match.`} />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[40px]">
                    <Checkbox
                      size="sm"
                      checked={allOnPage}
                      title="Select this page"
                      onChange={() => {
                        const next = new Set(ui.selected);
                        for (const r of rows) {
                          if (allOnPage) next.delete(r.id);
                          else next.add(r.id);
                        }
                        ui.set({ selected: next });
                      }}
                    />
                  </TableHead>
                  <TableHead className="cursor-pointer" onClick={() => sortBy('name')}>
                    Name{ui.sort?.field === 'name' ? (ui.sort.dir === 'asc' ? ' ▲' : ' ▼') : ''}
                  </TableHead>
                  {cols.map((c) => (
                    <TableHead
                      key={c.id}
                      className={`cursor-pointer ${c.numeric ? 'text-right' : ''}${narrow}`}
                      onClick={() => sortBy(c.id)}
                    >
                      {c.label}
                      {ui.sort?.field === c.id ? (ui.sort.dir === 'asc' ? ' ▲' : ' ▼') : ''}
                    </TableHead>
                  ))}
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => {
                  const current = ui.entry?.type === ui.type && ui.entry.id === r.id;
                  return (
                    <TableRow
                      key={r.id}
                      selected={current}
                      className="cursor-pointer"
                      onClick={() => ui.openEntry(ui.type, r.id)}
                    >
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          size="sm"
                          checked={ui.selected.has(r.id)}
                          title="Select"
                          onChange={(on) => {
                            const next = new Set(ui.selected);
                            if (on) next.add(r.id);
                            else next.delete(r.id);
                            ui.set({ selected: next });
                          }}
                        />
                      </TableCell>
                      <TableCell
                        className={`font-semibold ${r.decision.hidden ? 'text-muted-foreground line-through' : ''}`}
                      >
                        {r.name}
                        <span className="text-muted-foreground ml-2 font-mono text-[11px] font-normal no-underline">
                          {r.id}
                        </span>
                      </TableCell>
                      {cols.map((c) => (
                        <TableCell
                          key={c.id}
                          className={`${c.numeric ? 'text-right tabular-nums' : ''}${narrow}`}
                        >
                          {r.cols[c.id] == null
                            ? '—'
                            : typeof r.cols[c.id] === 'number'
                              ? Number(r.cols[c.id]).toLocaleString()
                              : String(r.cols[c.id])}
                        </TableCell>
                      ))}
                      <TableCell>
                        <StatusChip row={r} />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
          <div className="mt-3 flex items-center gap-3">
            <span className="text-muted-foreground text-xs">
              {total.toLocaleString()} {total === 1 ? def.one : def.many}
            </span>
            <span className="flex-1" />
            {total > rows.length && ui.selected.size === 0 && (
              <Button
                size="sm"
                variant="ghost"
                onClick={async () => {
                  const ids = await getAdmin().browseIds({ ...query, offset: 0, limit: undefined });
                  ui.set({ selected: new Set(ids) });
                }}
              >
                Select all {total.toLocaleString()}
              </Button>
            )}
            {total > PAGE && (
              <Pagination
                page={ui.page + 1}
                pageSize={PAGE}
                total={total}
                onPage={(p) => ui.set({ page: p - 1 })}
              />
            )}
          </div>
        </div>
        <SelectionDock
          count={ui.selected.size}
          total={total}
          onSelectAll={async () => {
            const ids = await getAdmin().browseIds({ ...query, offset: 0, limit: undefined });
            ui.set({ selected: new Set(ids) });
          }}
          onClear={() => ui.set({ selected: new Set() })}
          actions={
            <>
              <Button
                size="sm"
                variant="secondary"
                icon={EyeOff}
                onClick={async () => decide('hide', await selectedEntries())}
              >
                Hide
              </Button>
              <Button
                size="sm"
                variant="secondary"
                icon={Eye}
                onClick={async () => decide('keep', await selectedEntries())}
              >
                Keep visible
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={async () => decide(null, await selectedEntries())}
              >
                Remove my choice
              </Button>
              {ui.type === 'mob' && (
                <Button
                  size="sm"
                  variant="ghost"
                  icon={MapIcon}
                  onClick={async () => picker.openBulkMap(await selectedEntries())}
                >
                  Add to a map…
                </Button>
              )}
            </>
          }
        />
      </section>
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
