import { Info, Layers, X } from 'lucide-react';
import { Button, IconButton, Select, TextField } from '@scrolled/design';
import {
  CONTENT_FIELDS,
  findField,
  needsValue,
  opsForField,
  type Condition,
  type ConditionGroup,
  type ConditionOp,
  type ContentType,
  type FieldGroup,
} from '@scrolled/game-db/db/content';
import { newCondition } from '@/lib/conditions';
import { opLabel } from '@/lib/text';

type Item = Condition | ConditionGroup;

const GROUP_ORDER: FieldGroup[] = ['Text', 'Numbers', 'Dates', 'Yes or no', 'Links', 'Calculated'];

function FieldOptions({ type }: { type: ContentType }) {
  return (
    <>
      {GROUP_ORDER.map((g) => {
        const fields = CONTENT_FIELDS[type].filter((f) => f.group === g);
        if (!fields.length) return null;
        return (
          <optgroup key={g} label={g}>
            {fields.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </optgroup>
        );
      })}
    </>
  );
}

/** A dropdown that adds a condition for the chosen field. */
export function AddConditionSelect({
  type,
  label = 'Condition',
  onAdd,
}: {
  type: ContentType;
  label?: string;
  onAdd: (c: Condition) => void;
}) {
  return (
    <Select
      size="sm"
      value=""
      aria-label={`Add a ${label.toLowerCase()}`}
      className="w-[150px]"
      onChange={(e) => {
        if (e.target.value) onAdd(newCondition(type, e.target.value));
      }}
    >
      <option value="">+ {label}</option>
      <FieldOptions type={type} />
    </Select>
  );
}

function ConditionRow({
  type,
  value,
  lead,
  onChange,
  onRemove,
}: {
  type: ContentType;
  value: Condition;
  lead: string;
  onChange: (c: Condition) => void;
  onRemove: () => void;
}) {
  const field = findField(type, value.field);
  if (!field) return null;
  const ops = opsForField(field);
  const hint =
    value.op === 'nonLatin' || value.op === 'latinOnly'
      ? 'This looks at the alphabet, such as Korean or Chinese letters. It can’t tell English from French or Spanish. For a dataset written in another alphabet, use “uses Latin letters only”.'
      : field.help;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-1.5">
        <span className="text-muted-foreground w-[44px] flex-none text-right text-xs font-bold">
          {lead}
        </span>
        {field.kind !== 'bool' && (
          <Select
            size="sm"
            className="min-w-[110px] max-w-[210px] flex-1"
            aria-label="Field"
            value={value.field}
            onChange={(e) => onChange(newCondition(type, e.target.value))}
          >
            <FieldOptions type={type} />
          </Select>
        )}
        <Select
          size="sm"
          className="min-w-[110px] max-w-[260px] flex-1"
          aria-label="Test"
          value={value.op}
          onChange={(e) =>
            onChange({ ...value, op: e.target.value as ConditionOp, value: value.value })
          }
        >
          {ops.map((op) => (
            <option key={op} value={op}>
              {opLabel(field, op)}
            </option>
          ))}
        </Select>
        {needsValue(value.op) && (
          <TextField
            size="sm"
            className="w-[110px] flex-none"
            aria-label="Value"
            inputMode={field.kind === 'number' ? 'decimal' : undefined}
            placeholder={
              field.kind === 'date' ? 'YYYY-MM-DD' : field.kind === 'number' ? 'number' : 'text'
            }
            value={value.value === undefined ? '' : String(value.value)}
            onChange={(e) => {
              const raw = e.target.value;
              const next =
                field.kind === 'number' && raw !== '' && Number.isFinite(Number(raw))
                  ? Number(raw)
                  : raw;
              onChange({ ...value, value: next });
            }}
          />
        )}
        {field.kind === 'bool' && (
          <span className="text-muted-foreground min-w-0 truncate text-xs">({field.label})</span>
        )}
        <span className="flex-1" />
        <IconButton
          icon={X}
          label="Remove condition"
          variant="ghost"
          size={28}
          onClick={onRemove}
        />
      </div>
      {hint && (
        <div className="text-muted-foreground bg-muted ml-[50px] flex gap-1.5 rounded-lg px-2.5 py-1.5 text-xs">
          <Info className="mt-0.5 h-3.5 w-3.5 flex-none" />
          <span>{hint}</span>
        </div>
      )}
    </div>
  );
}

/**
 * Conditions joined by all/any, with at most one group, so "A and (B or C)"
 * reads plainly and never needs code.
 */
export function ConditionList({
  type,
  match,
  items,
  onChange,
  allowGroup = false,
}: {
  type: ContentType;
  match: 'all' | 'any';
  items: Item[];
  onChange: (items: Item[]) => void;
  allowGroup?: boolean;
}) {
  const join = match === 'all' ? 'and' : 'or';
  const set = (i: number, next: Item | null) => {
    const copy = items.slice();
    if (next) copy[i] = next;
    else copy.splice(i, 1);
    onChange(copy);
  };
  return (
    <div className="flex flex-col gap-1.5">
      {items.map((item, i) =>
        'group' in item ? (
          <div
            key={i}
            className="border-border ml-[50px] flex flex-col gap-1.5 rounded-xl border-2 border-dashed p-2"
          >
            <div className="flex items-center gap-1.5 text-sm font-semibold">
              <span className="text-muted-foreground text-xs font-bold">{i ? join : 'where'}</span>
              <Select
                size="sm"
                className="w-[80px]"
                aria-label="Group joins with"
                value={item.group}
                onChange={(e) => set(i, { ...item, group: e.target.value as 'all' | 'any' })}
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
                onClick={() => set(i, null)}
              />
            </div>
            {item.conditions.map((c, j) => (
              <ConditionRow
                key={j}
                type={type}
                value={c}
                lead={j ? (item.group === 'all' ? 'and' : 'or') : ''}
                onChange={(next) => {
                  const conditions = item.conditions.slice();
                  conditions[j] = next;
                  set(i, { ...item, conditions });
                }}
                onRemove={() => {
                  const conditions = item.conditions.filter((_, k) => k !== j);
                  set(i, conditions.length ? { ...item, conditions } : null);
                }}
              />
            ))}
            <div className="ml-[50px]">
              <AddConditionSelect
                type={type}
                label="Add to group"
                onAdd={(c) => set(i, { ...item, conditions: [...item.conditions, c] })}
              />
            </div>
          </div>
        ) : (
          <ConditionRow
            key={i}
            type={type}
            value={item}
            lead={i ? join : 'where'}
            onChange={(next) => set(i, next)}
            onRemove={() => set(i, null)}
          />
        ),
      )}
      {allowGroup && (
        <div className="ml-[50px] flex gap-1.5">
          <AddConditionSelect type={type} onAdd={(c) => onChange([...items, c])} />
          {!items.some((x) => 'group' in x) && (
            <Button
              size="sm"
              variant="ghost"
              icon={Layers}
              onClick={() =>
                onChange([
                  ...items,
                  { group: 'any', conditions: [newCondition(type, CONTENT_FIELDS[type][0]!.id)] },
                ])
              }
            >
              Group of conditions
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
