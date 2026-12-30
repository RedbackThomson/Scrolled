import { useMemo, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Info, Layers, Plus, X } from 'lucide-react';
import {
  Button,
  FilterChip,
  FilterMenu,
  IconButton,
  PopoverPanel,
  Select,
  usePopover,
} from '@scrolled/design';
import {
  columnHue,
  filterValueLabel,
  type ColumnFilter,
  type FilterableCol,
} from '@scrolled/list-filters';
import {
  CONTENT_TYPE_DEFS,
  filterColumns,
  filterToRuleItems,
  findField,
  replaceChip,
  ruleChips,
  type Condition,
  type ConditionGroup,
  type ContentType,
  type RuleChip,
} from '@scrolled/game-db/db/content';
import { getAdmin } from '@/lib/client';
import { conditionText } from '@/lib/text';
import { useApplied } from '@/lib/useApplied';
import { useUi } from '@/stores/ui';
import { BrowseFilterPanel } from '@/components/browse/BrowseFilterPanel';

type Item = Condition | ConditionGroup;

const LETTERS_HINT =
  'Letters look at the alphabet, such as Korean or Chinese letters. They can’t tell English from French or Spanish.';

/** Which list a chip edit lands in, and which chip; no indexes means a new one. */
interface Target {
  group: number | null;
  indexes: number[];
  columnId: string | null;
}

const today = () => new Date().toISOString().slice(0, 10);

/**
 * A rule's conditions as filter chips, edited with the same field menu and
 * value panels as the Browse filters. Groups hold one level of "A and (B or C)".
 */
export function ConditionBuilder({
  type,
  match,
  items,
  onChange,
}: {
  type: ContentType;
  match: 'all' | 'any';
  items: Item[];
  onChange: (items: Item[]) => void;
}) {
  const applied = useApplied();
  const notify = useUi((s) => s.notify);
  const pop = usePopover<HTMLButtonElement, HTMLDivElement>({ gap: 10 });
  const [target, setTarget] = useState<Target | null>(null);
  const choices = useQuery({
    queryKey: ['choices', applied, type],
    queryFn: () => getAdmin().choiceValues(type),
    enabled: applied >= 0,
  });
  const columns = useMemo(
    () => filterColumns(type, { choices: choices.data ?? {}, today: today() }),
    [type, choices.data],
  );
  const colFor = (id: string) => columns.find((c) => c.id === id);
  const def = CONTENT_TYPE_DEFS[type];

  const listOf = (group: number | null) => {
    if (group === null) return { list: items, join: match };
    const g = items[group] as ConditionGroup;
    return { list: g.conditions as Item[], join: g.group };
  };

  const open = (anchor: HTMLElement, next: Target) => {
    setTarget(next);
    pop.openAt(anchor);
  };

  const setList = (group: number | null, list: Item[]) => {
    if (group === null) return onChange(list);
    const copy = items.slice();
    copy[group] = { ...(items[group] as ConditionGroup), conditions: list as Condition[] };
    onChange(copy);
  };

  const commit = (columnId: string, filter: ColumnFilter | null) => {
    if (!target) return;
    const { list, join } = listOf(target.group);
    const same = ruleChips(type, join, list).find(
      (c) => 'columnId' in c && c.columnId === columnId,
    );
    const indexes = target.indexes.length ? target.indexes : (same?.indexes ?? []);
    const next = filter
      ? filterToRuleItems(type, join, columnId, filter, target.group !== null)
      : [];
    if (!next) {
      notify(`An “${join}” group can’t hold that. Add it outside the group instead.`);
      return;
    }
    setList(target.group, replaceChip(list, indexes, next));
  };

  // Counts in the panel follow the other conditions only when they all must hold.
  const countFilters = (t: Target): Record<string, ColumnFilter> => {
    const { list, join } = listOf(t.group);
    const out: Record<string, ColumnFilter> = {};
    for (const chip of ruleChips(type, join, list)) {
      if (!('columnId' in chip)) continue;
      const mine = t.indexes.length > 0 && chip.indexes[0] === t.indexes[0];
      if (mine || (join === 'all' && t.group === null)) out[chip.columnId] = chip.filter;
    }
    return out;
  };

  const panel = (col: FilterableCol, filters: Record<string, ColumnFilter>, back?: ReactNode) => (
    <BrowseFilterPanel
      type={type}
      col={col}
      filters={filters}
      onChange={commit}
      onClose={pop.close}
      leading={back}
      entityPlural={def.many}
    />
  );

  const shown = pop.open ? target : null;
  const shownCol = shown?.columnId
    ? withValues(colFor(shown.columnId), countFilters(shown)[shown.columnId])
    : undefined;

  const chipRow = (group: number | null) => {
    const { list, join } = listOf(group);
    const word = join === 'all' ? 'and' : 'or';
    const chips = ruleChips(type, join, list).filter((c) => !('item' in c && 'group' in c.item));
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        {chips.map((chip, i) => (
          <span key={chip.indexes.join(',')} className="contents">
            {i > 0 && <span className="text-muted-foreground text-xs font-bold">{word}</span>}
            <ChipFor
              chip={chip}
              type={type}
              col={'columnId' in chip ? colFor(chip.columnId) : undefined}
              editing={shown?.group === group && shown.indexes[0] === chip.indexes[0]}
              onEdit={(anchor) =>
                'columnId' in chip &&
                open(anchor, { group, indexes: chip.indexes, columnId: chip.columnId })
              }
              onRemove={() => setList(group, replaceChip(list, chip.indexes, []))}
            />
          </span>
        ))}
        <Button
          size="sm"
          variant="ghost"
          icon={Plus}
          aria-label={group === null ? 'Add a condition' : 'Add to group'}
          onClick={(e) => open(e.currentTarget, { group, indexes: [], columnId: null })}
        >
          {group === null ? 'Condition' : 'Add to group'}
        </Button>
      </div>
    );
  };

  const groups = items.flatMap((item, i) =>
    'group' in item && !ruleChips(type, match, [item]).some((c) => 'columnId' in c) ? [i] : [],
  );
  const hints = hintsFor(type, items);

  return (
    <div className="flex flex-col gap-2">
      {chipRow(null)}
      {groups.map((g) => {
        const group = items[g] as ConditionGroup;
        return (
          <div
            key={g}
            className="border-border flex flex-col gap-1.5 rounded-xl border-2 border-dashed p-2"
          >
            <div className="flex items-center gap-1.5 text-sm font-semibold">
              <span className="text-muted-foreground text-xs font-bold">
                {match === 'all' ? 'and' : 'or'}
              </span>
              <Select
                size="sm"
                className="w-[80px]"
                aria-label="Group joins with"
                value={group.group}
                onChange={(e) => {
                  const copy = items.slice();
                  copy[g] = { ...group, group: e.target.value as 'all' | 'any' };
                  onChange(copy);
                }}
              >
                <option value="any">any</option>
                <option value="all">all</option>
              </Select>
              of these:
              <span className="flex-1" />
              <IconButton
                icon={X}
                label="Remove group"
                variant="ghost"
                size={28}
                onClick={() => onChange(items.filter((_, k) => k !== g))}
              />
            </div>
            {chipRow(g)}
          </div>
        );
      })}
      {groups.length === 0 && (
        <div>
          <Button
            size="sm"
            variant="ghost"
            icon={Layers}
            onClick={() => onChange([...items, { group: 'any', conditions: [] }])}
          >
            Group of conditions
          </Button>
        </div>
      )}
      {hints.map((h) => (
        <div
          key={h}
          className="text-muted-foreground bg-muted flex gap-1.5 rounded-lg px-2.5 py-1.5 text-xs"
        >
          <Info className="mt-0.5 h-3.5 w-3.5 flex-none" />
          <span>{h}</span>
        </div>
      ))}
      {shown && (
        <PopoverPanel
          label={shownCol ? `${shownCol.label} condition` : 'Add a condition'}
          onClose={pop.close}
          panelRef={pop.popoverRef}
          coords={pop.coords}
          widthClassName={shownCol ? 'w-[330px]' : 'w-80'}
          arrowLeft={pop.coords ? pop.coords.anchorX - pop.coords.left : undefined}
          className="rounded-[18px]"
        >
          {shownCol ? (
            panel(shownCol, countFilters(shown))
          ) : (
            <FilterMenu
              filterable={columns}
              filters={countFilters(shown)}
              onChange={commit}
              onClose={pop.close}
              renderPanel={(col, back) => panel(col, countFilters(shown), back)}
            />
          )}
        </PopoverPanel>
      )}
    </div>
  );
}

function ChipFor({
  chip,
  type,
  col,
  editing,
  onEdit,
  onRemove,
}: {
  chip: RuleChip;
  type: ContentType;
  col: FilterableCol | undefined;
  editing: boolean;
  onEdit: (anchor: HTMLElement) => void;
  onRemove: () => void;
}) {
  if ('columnId' in chip && col)
    return (
      <FilterChip
        label={col.label}
        value={filterValueLabel(col, chip.filter)}
        hue={columnHue(chip.columnId)}
        onEdit={onEdit}
        editing={editing}
        onRemove={onRemove}
      />
    );
  const item = 'item' in chip ? chip.item : null;
  const text = item && !('group' in item) ? conditionText(type, item) : 'Unknown condition';
  return <FilterChip label={text} hue={0} onRemove={onRemove} />;
}

/** Keeps a saved choice the dataset no longer offers, such as an older "before" date. */
function withValues(col: FilterableCol | undefined, filter: ColumnFilter | undefined) {
  if (!col || col.type !== 'enum' || filter?.kind !== 'enum') return col;
  const options = col.enumOptions ?? [];
  const missing = filter.values.filter((v) => !options.includes(v));
  return missing.length ? { ...col, enumOptions: [...options, ...missing] } : col;
}

function hintsFor(type: ContentType, items: Item[]): string[] {
  const out = new Set<string>();
  const visit = (c: Condition) => {
    if (c.op === 'nonLatin' || c.op === 'latinOnly') out.add(LETTERS_HINT);
    const help = findField(type, c.field)?.help;
    if (help) out.add(help);
  };
  for (const item of items) {
    if ('group' in item) item.conditions.forEach(visit);
    else visit(item);
  }
  return [...out];
}
