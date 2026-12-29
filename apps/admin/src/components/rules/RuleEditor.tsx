import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Check,
  Copy,
  Eye,
  Info,
  Link as LinkIcon,
  Search,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import {
  Button,
  Callout,
  Chip,
  IconButton,
  Panel,
  Select,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TextField,
} from '@scrolled/design';
import {
  CONTENT_TYPE_DEFS,
  CONTENT_TYPES,
  type ContentRule,
  type ContentType,
} from '@scrolled/game-db/db/content';
import { getAdmin } from '@/lib/client';
import { choiceFor, setChoices, updateRule } from '@/lib/edits';
import { newId, plural } from '@/lib/text';
import { useApplied } from '@/lib/useApplied';
import { useMediaQuery } from '@/lib/useMediaQuery';
import { useDraft } from '@/stores/draft';
import { useUi } from '@/stores/ui';
import { ConditionList } from '@/components/conditions/ConditionList';
import { unseenCount } from '@/components/rules/useRules';

/** Matches per rule as of the edit before last, for "since your last edit". Lives for the session. */
const history = new Map<string, { last: Set<number>; prev?: Set<number> }>();

function trackDelta(ruleId: string, ids: number[] | undefined) {
  if (!ids) return history.get(ruleId)?.prev;
  const now = new Set(ids);
  const h = history.get(ruleId);
  if (!h) history.set(ruleId, { last: now });
  else if (h.last.size !== now.size || ids.some((id) => !h.last.has(id)))
    history.set(ruleId, { last: now, prev: h.last });
  return history.get(ruleId)?.prev;
}

export function RuleEditor({ rule }: { rule: ContentRule }) {
  const applied = useApplied();
  const file = useDraft((s) => s.file);
  const change = useDraft((s) => s.change);
  const ui = useUi();
  const [search, setSearch] = useState('');
  const [onlyDelta, setOnlyDelta] = useState(false);
  const [onlyNew, setOnlyNew] = useState(false);
  const def = CONTENT_TYPE_DEFS[rule.type];
  // With the entry panel open beside a small window, labels would push the buttons onto a new line.
  const small = useMediaQuery('(max-width: 1399px)');
  const compact = small && ui.entry?.type === rule.type;
  const save = (next: ContentRule, coalesce?: string) =>
    change((f) => updateRule(f, next), coalesce);

  const counted = useQuery({
    queryKey: ['ruleCount', applied, rule.type, rule.match, rule.conditions],
    queryFn: () => getAdmin().ruleView(rule, { limit: 0 }),
    enabled: applied >= 0,
    placeholderData: (prev) => prev,
  });
  const ids = counted.data?.ids;
  const prev = trackDelta(rule.id, ids);
  const matched = new Set(ids ?? []);
  const added = prev && ids ? ids.filter((id) => !prev.has(id)) : [];
  const removed = prev ? [...prev].filter((id) => !matched.has(id)) : [];
  const fresh = ids ? unseenCount(rule, ids) : null;
  const seen = new Set(rule.seen ?? []);
  const onlyIds =
    onlyDelta && prev
      ? [...added, ...removed]
      : onlyNew && rule.seen
        ? (ids ?? []).filter((id) => !seen.has(id))
        : undefined;

  const view = useQuery({
    queryKey: [
      'ruleView',
      applied,
      rule.type,
      rule.match,
      rule.conditions,
      rule.action,
      search,
      onlyIds,
    ],
    queryFn: () => getAdmin().ruleView(rule, { search, onlyIds, limit: 60 }),
    enabled: applied >= 0,
    placeholderData: (p) => p,
  });
  const v = view.data;
  const count = counted.data?.count ?? 0;
  const keptByYou = file.choices.filter(
    (c) => c.type === rule.type && c.decision === 'keep' && matched.has(c.id),
  ).length;

  const setType = (type: ContentType) => save({ ...rule, type, conditions: [] });
  const keep = (row: { id: number; name: string }) => {
    const kept = choiceFor(file, rule.type, row.id)?.decision === 'keep';
    change((f) => setChoices(f, rule.type, [row], kept ? null : 'keep'));
    ui.notify(kept ? 'Removed your choice' : `Kept ${row.name} visible`, true);
  };

  const duplicate = () => {
    const copy = { ...rule, id: newId('r'), name: `${rule.name} (copy)`, seen: undefined };
    save(copy);
    ui.set({ ruleId: copy.id });
  };
  const remove = () => {
    change((f) => ({ ...f, rules: f.rules.filter((r) => r.id !== rule.id) }));
    ui.set({ ruleId: null });
    ui.notify(`Deleted “${rule.name}”`, true);
  };

  return (
    <div className="min-w-0 flex-1 overflow-auto px-6 py-5 max-[1280px]:px-4">
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <TextField
            className="min-w-0 flex-1"
            inputClassName="font-display text-lg font-semibold"
            aria-label="Rule name"
            value={rule.name}
            onChange={(e) => save({ ...rule, name: e.target.value }, `rule-name:${rule.id}`)}
          />
          <Switch
            checked={rule.enabled}
            onChange={(enabled) => save({ ...rule, enabled })}
            ariaLabel="Rule on or off"
          />
          <span className="w-6 text-xs font-bold">{rule.enabled ? 'On' : 'Off'}</span>
          {compact ? (
            <>
              <IconButton
                icon={Copy}
                label="Duplicate"
                variant="ghost"
                size={32}
                onClick={duplicate}
              />
              <IconButton icon={Trash2} label="Delete" variant="ghost" size={32} onClick={remove} />
            </>
          ) : (
            <>
              <Button size="sm" variant="ghost" icon={Copy} onClick={duplicate}>
                Duplicate
              </Button>
              <Button size="sm" variant="ghost" icon={Trash2} onClick={remove}>
                Delete
              </Button>
            </>
          )}
        </div>

        <Panel variant="rim" padding={16} gap={10}>
          <div className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
            <Select
              size="sm"
              className="w-[86px]"
              aria-label="Hide or keep"
              value={rule.action}
              onChange={(e) => save({ ...rule, action: e.target.value as 'hide' | 'keep' })}
            >
              <option value="hide">Hide</option>
              <option value="keep">Keep</option>
            </Select>
            <Select
              size="sm"
              className="w-[110px]"
              aria-label="Type"
              value={rule.type}
              onChange={(e) => setType(e.target.value as ContentType)}
            >
              {CONTENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {CONTENT_TYPE_DEFS[t].many}
                </option>
              ))}
            </Select>
            where
            <Select
              size="sm"
              className="w-[70px]"
              aria-label="All or any"
              value={rule.match}
              onChange={(e) => save({ ...rule, match: e.target.value as 'all' | 'any' })}
            >
              <option value="all">all</option>
              <option value="any">any</option>
            </Select>
            of these are true:
          </div>
          {rule.conditions.length === 0 && (
            <div className="text-muted-foreground ml-[50px] text-xs">Add a condition to start.</div>
          )}
          <ConditionList
            type={rule.type}
            match={rule.match}
            items={rule.conditions}
            allowGroup
            onChange={(conditions) => save({ ...rule, conditions }, `rule-conds:${rule.id}`)}
          />
          {v?.absence && (
            <Callout tone="warn" icon={TriangleAlert}>
              <b>This rule relies on something missing.</b> Missing data doesn’t prove something is
              gone: server scripts place many bosses and NPCs.
              {v.bosses.count > 0 &&
                ` ${plural(v.bosses.count, 'boss', 'bosses')} match${v.bosses.count === 1 ? 'es' : ''} right now, including ${v.bosses.names.join(', ')}.`}
            </Callout>
          )}
          {rule.action === 'keep' && (
            <Callout icon={Info}>
              Keep rules beat Hide rules. Your choices about single entries beat both.
            </Callout>
          )}
        </Panel>

        <div className="flex flex-wrap items-end gap-4">
          <div>
            <div className="font-display text-3xl font-bold tabular-nums leading-none">
              {count.toLocaleString()}
            </div>
            <div className="text-muted-foreground mt-1 text-xs">
              {count === 1 ? def.one : def.many} match
              {rule.enabled ? '' : ' · rule is off, so nothing changes yet'}
              {counted.data && (
                <span title="How long the count took">
                  {' '}
                  · {Math.max(1, Math.round(counted.data.ms))} ms
                </span>
              )}
            </div>
          </div>
          {prev && (
            <div className="text-sm">
              Since your last edit:{' '}
              <b className="text-[var(--danger)]">+{added.length.toLocaleString()}</b>{' '}
              <b className="text-[var(--ok)]">−{removed.length.toLocaleString()}</b>{' '}
              <Button
                size="sm"
                variant="ghost"
                onClick={() => (setOnlyDelta((o) => !o), setOnlyNew(false))}
              >
                {onlyDelta ? 'Show all matches' : 'Show only these'}
              </Button>
            </div>
          )}
          <span className="flex-1" />
          {keptByYou > 0 && (
            <Chip tone="ok" icon={Eye}>
              {keptByYou.toLocaleString()} kept visible by you
            </Chip>
          )}
        </div>

        {ids && ids.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {fresh == null ? (
              <span className="text-muted-foreground text-xs">
                Mark these as reviewed and new matches will be flagged later.
              </span>
            ) : fresh > 0 ? (
              <>
                <Chip tone="gold">{fresh.toLocaleString()} new since you last reviewed</Chip>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => (setOnlyNew((o) => !o), setOnlyDelta(false))}
                >
                  {onlyNew ? 'Show all matches' : 'Show only new'}
                </Button>
              </>
            ) : (
              <span className="text-muted-foreground text-xs">You’ve reviewed every match.</span>
            )}
            {fresh !== 0 && (
              <Button
                size="sm"
                variant="secondary"
                icon={Check}
                onClick={() => {
                  save({ ...rule, seen: [...ids].sort((a, b) => a - b) });
                  setOnlyNew(false);
                  ui.notify('Marked as reviewed', true);
                }}
              >
                Mark as reviewed
              </Button>
            )}
          </div>
        )}

        <TextField
          size="sm"
          icon={Search}
          placeholder="Search matches"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead />
              <TableHead className="w-[150px]" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {(v?.rows ?? []).map((r) => {
              const kept = choiceFor(file, rule.type, r.id)?.decision === 'keep';
              return (
                <TableRow
                  key={r.id}
                  selected={ui.entry?.type === rule.type && ui.entry.id === r.id}
                  className="cursor-pointer"
                  onClick={() => ui.set({ entry: { type: rule.type, id: r.id } })}
                >
                  <TableCell className="font-semibold">
                    {r.name}
                    <span className="text-muted-foreground ml-2 font-mono text-[11px] font-normal">
                      {r.id}
                    </span>
                  </TableCell>
                  <TableCell>
                    <span className="flex flex-wrap gap-1">
                      {onlyDelta &&
                        (r.matches ? (
                          <Chip tone="danger">+ new match</Chip>
                        ) : (
                          <Chip tone="ok">− no longer matches</Chip>
                        ))}
                      {!onlyDelta && rule.seen && r.matches && !seen.has(r.id) && (
                        <Chip tone="gold">New</Chip>
                      )}
                      {r.neededByOutside > 0 && (
                        <Chip tone="gold" icon={LinkIcon}>
                          Needed by {plural(r.neededByOutside, 'quest')} this rule doesn’t hide
                        </Chip>
                      )}
                    </span>
                  </TableCell>
                  <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                    <Button
                      size="sm"
                      variant={kept ? 'secondary' : 'ghost'}
                      icon={kept ? Check : Eye}
                      onClick={() => keep(r)}
                    >
                      {kept ? 'Kept visible' : 'Keep visible'}
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
            {v && v.rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={3} className="text-muted-foreground italic">
                  None.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
        {v && v.total > v.rows.length && (
          <div className="text-muted-foreground text-xs">
            Showing {v.rows.length} of {v.total.toLocaleString()}. Search to find others.
          </div>
        )}
      </div>
    </div>
  );
}
