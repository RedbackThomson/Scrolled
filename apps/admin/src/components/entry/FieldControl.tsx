import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChoiceList, NumberField, Select, Switch, TextArea, TextField } from '@scrolled/design';
import { CONTENT_TYPE_DEFS, type ContentType, type EditField } from '@scrolled/game-db/db/content';
import { ELEMENT_ORDER } from '@scrolled/game-db/domain/mobElements';
import { getAdmin } from '@/lib/client';
import {
  CLASS_OPTIONS,
  ELEMENT_STATUSES,
  JOB_OPTIONS,
  cap,
  choiceLabel,
  classValue,
  classesOf,
  elementsOf,
  elementsValue,
  jobsValue,
  parseJobs,
  type Value,
} from '@/lib/fieldDisplay';
import { useApplied } from '@/lib/useApplied';

export interface FieldControlProps {
  type: ContentType;
  field: EditField;
  /** The value being edited; `undefined` while what was typed isn't usable */
  value: Value | undefined;
  /** Name of the entry a reference points at */
  display?: string;
  onChange: (next: Value | undefined) => void;
}

/** The control that suits one editable field, from its kind and limits. */
export function FieldControl({ type, field, value, display, onChange }: FieldControlProps) {
  const label = cap(field.label);
  switch (field.kind) {
    case 'text':
      return (
        <TextField
          size="sm"
          variant="sunken"
          autoFocus
          aria-label={label}
          value={value == null ? '' : String(value)}
          onChange={(e) =>
            onChange(field.nullable && e.target.value === '' ? null : e.target.value)
          }
        />
      );
    case 'longText':
      return (
        <TextArea
          aria-label={label}
          rows={4}
          autoFocus
          value={value == null ? '' : String(value)}
          onChange={(e) =>
            onChange(field.nullable && e.target.value === '' ? null : e.target.value)
          }
        />
      );
    case 'int':
    case 'decimal':
      return (
        <NumberField
          size="sm"
          variant="sunken"
          autoFocus
          aria-label={label}
          value={typeof value === 'number' ? value : null}
          min={field.min}
          max={field.max}
          decimal={field.kind === 'decimal'}
          clearable={field.nullable}
          unit={field.unit}
          onChange={onChange}
        />
      );
    case 'bool':
      return (
        <span className="flex items-center gap-2 text-sm font-semibold">
          <Switch
            checked={Number(value) === 1}
            onChange={(on) => onChange(on ? 1 : 0)}
            ariaLabel={label}
          />
          {Number(value) === 1 ? 'Yes' : 'No'}
        </span>
      );
    case 'date':
      return (
        <TextField
          size="sm"
          variant="sunken"
          type="date"
          aria-label={label}
          value={value == null ? '' : String(value).slice(0, 10)}
          onChange={(e) => onChange(e.target.value ? `${e.target.value}T00:00` : null)}
        />
      );
    case 'choice':
      return <ChoiceControl type={type} field={field} value={value} onChange={onChange} />;
    case 'ref':
      return <RefControl field={field} value={value} display={display} onChange={onChange} />;
    case 'jobs':
      return (
        <ChoiceList
          label={label}
          multiple
          options={JOB_OPTIONS}
          value={parseJobs(value ?? null).map(String)}
          onChange={(ids) => onChange(jobsValue(ids.map(Number)))}
          emptyLabel="Any job"
          placeholder="Search jobs"
        />
      );
    case 'equipJobs': {
      const picked: string[] = classesOf(value ?? null);
      return (
        <ChoiceList
          label={label}
          multiple
          options={CLASS_OPTIONS}
          value={picked}
          onChange={(next) => {
            const added = next.find((c) => !picked.includes(c));
            const classes =
              added === 'Beginner'
                ? ['Beginner']
                : next.filter((c) => c !== 'Beginner' || next.length === 1);
            onChange(classValue(classes));
          }}
          emptyLabel="Any class"
          placeholder="Search classes"
        />
      );
    }
    case 'elements': {
      const map = elementsOf(value ?? null);
      return (
        <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
          {ELEMENT_ORDER.map((name) => (
            <label
              key={name}
              className="flex items-center justify-between gap-2 text-xs font-semibold"
            >
              {name}
              <Select
                size="sm"
                className="w-[96px]"
                aria-label={name}
                value={map[name]}
                onChange={(e) =>
                  onChange(
                    elementsValue({ ...map, [name]: e.target.value as (typeof map)[typeof name] }),
                  )
                }
              >
                {ELEMENT_STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </Select>
            </label>
          ))}
        </div>
      );
    }
  }
}

function ChoiceControl({ type, field, value, onChange }: Omit<FieldControlProps, 'display'>) {
  const applied = useApplied();
  const choices = useQuery({
    queryKey: ['editChoices', applied, type, field.id],
    queryFn: () => getAdmin().editChoices(type, field.id),
    enabled: applied >= 0,
  });
  return (
    <ChoiceList
      label={cap(field.label)}
      options={(choices.data ?? []).map((v) => ({ value: v, label: choiceLabel(field, v) }))}
      value={value == null || value === '' ? [] : [String(value)]}
      onChange={(next) => onChange(next[0] ?? (field.nullable ? null : undefined))}
      allowNew
      labelFor={(v) => choiceLabel(field, v)}
      placeholder={`Search or add a ${field.label}`}
    />
  );
}

function RefControl({ field, value, display, onChange }: Omit<FieldControlProps, 'type'>) {
  const [q, setQ] = useState('');
  const [names, setNames] = useState(
    () => new Map(value != null && display ? [[String(value), display]] : []),
  );
  const to = field.ref!;
  const results = useQuery({
    queryKey: ['refSearch', to, q],
    queryFn: () => getAdmin().search(to, q.trim(), 12),
    enabled: q.trim().length > 0,
    placeholderData: (prev) => prev,
  });
  const options = q.trim()
    ? (results.data ?? []).map((r) => ({ value: String(r.id), label: r.name, hint: String(r.id) }))
    : [];
  return (
    <ChoiceList
      label={cap(field.label)}
      options={options}
      value={value == null ? [] : [String(value)]}
      onChange={(next) => {
        const id = next[0];
        const hit = options.find((o) => o.value === id);
        if (hit) setNames((m) => new Map(m).set(hit.value, hit.label));
        onChange(id === undefined ? null : Number(id));
      }}
      query={q}
      onQueryChange={setQ}
      labelFor={(v) => names.get(v) ?? `${CONTENT_TYPE_DEFS[to].one} ${v}`}
      placeholder={`Search ${CONTENT_TYPE_DEFS[to].many}`}
    />
  );
}
