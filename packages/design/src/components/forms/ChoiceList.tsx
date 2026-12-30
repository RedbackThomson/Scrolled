import { useMemo, useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import { cn } from '../../lib/cn';
import { Command, CommandEmpty, CommandGroup, CommandItem, CommandList } from '../overlays/Command';
import { Command as CommandPrimitive } from 'cmdk';

export interface ChoiceOption {
  value: string;
  label: string;
  /** Options with the same group sit under one heading */
  group?: string;
  /** Muted text after the label, e.g. a count */
  hint?: string;
}

export interface ChoiceListProps {
  /** Accessible name for the list */
  label: string;
  options: readonly ChoiceOption[];
  value: readonly string[];
  onChange: (next: string[]) => void;
  /** Pick any number; otherwise picking replaces the choice */
  multiple?: boolean;
  /** Offer what was typed as a new value */
  allowNew?: boolean;
  /** Set to search outside, e.g. across thousands of entries; options are then shown as given */
  query?: string;
  onQueryChange?: (q: string) => void;
  placeholder?: string;
  /** What an empty choice means, e.g. "Any class" */
  emptyLabel?: string;
  /** Label of a chosen value that isn't among the options */
  labelFor?: (value: string) => string;
}

/**
 * A searchable list to pick one or several values in place, sized for an
 * editing panel rather than a popover. Long lists stay quick to scan by typing.
 */
export function ChoiceList({
  label,
  options,
  value,
  onChange,
  multiple = false,
  allowNew = false,
  query: outerQuery,
  onQueryChange,
  placeholder = 'Search',
  emptyLabel,
  labelFor,
}: ChoiceListProps) {
  const [innerQuery, setInnerQuery] = useState('');
  const external = onQueryChange !== undefined;
  const query = external ? (outerQuery ?? '') : innerQuery;
  const setQuery = external ? onQueryChange : setInnerQuery;
  const q = query.trim().toLowerCase();
  // Lists searched elsewhere have nothing to offer until the first letter.
  const closed = external && !q;

  const shown = useMemo(
    () =>
      external || !q
        ? options
        : options.filter(
            (o) => o.label.toLowerCase().includes(q) || o.value.toLowerCase().includes(q),
          ),
    [options, q, external],
  );
  const groups = useMemo(() => {
    const out = new Map<string, ChoiceOption[]>();
    for (const o of shown) {
      const key = o.group ?? '';
      out.set(key, [...(out.get(key) ?? []), o]);
    }
    return [...out];
  }, [shown]);

  const selected = new Set(value);
  const nameOf = (v: string) => options.find((o) => o.value === v)?.label ?? labelFor?.(v) ?? v;
  const toggle = (v: string) => {
    if (!multiple) return onChange(selected.has(v) ? [] : [v]);
    onChange(selected.has(v) ? value.filter((x) => x !== v) : [...value, v]);
  };
  const typed = query.trim();
  const canAdd =
    allowNew && typed !== '' && !options.some((o) => o.label.toLowerCase() === typed.toLowerCase());

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex min-h-7 flex-wrap items-center gap-1">
        {value.length === 0 ? (
          <span className="text-muted-foreground text-xs font-semibold italic">
            {emptyLabel ?? 'None'}
          </span>
        ) : (
          value.map((v) => (
            <span
              key={v}
              className="bg-card shadow-rim inline-flex items-center gap-1 rounded-full py-0.5 pl-2.5 pr-1 text-xs font-semibold"
            >
              {nameOf(v)}
              <button
                type="button"
                aria-label={`Remove ${nameOf(v)}`}
                onClick={() => toggle(v)}
                className="sc-focus-ring text-muted-foreground hover:text-foreground rounded-full p-0.5"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))
        )}
      </div>
      <Command
        shouldFilter={false}
        label={label}
        className="bg-card shadow-rim overflow-hidden rounded-xl"
      >
        <CommandPrimitive.Input
          value={query}
          onValueChange={setQuery}
          placeholder={placeholder}
          className={cn(
            'placeholder:text-muted-foreground h-8 w-full bg-transparent px-2.5 text-xs font-medium outline-none',
            !closed && 'border-muted border-b-2',
          )}
        />
        {!closed && (
          <CommandList className="max-h-48 p-1">
            <CommandEmpty className="py-3 text-center text-xs">No matches</CommandEmpty>
            {groups.map(([group, list]) => (
              <CommandGroup key={group || '-'} heading={group || undefined}>
                {list.map((o) => (
                  <CommandItem
                    key={o.value}
                    value={o.value}
                    onSelect={() => toggle(o.value)}
                    className="py-1 text-xs"
                  >
                    <Check
                      className={cn(
                        'h-3.5 w-3.5 flex-none',
                        selected.has(o.value) ? 'opacity-100' : 'opacity-0',
                      )}
                    />
                    <span className="min-w-0 flex-1 truncate">{o.label}</span>
                    {o.hint && <span className="text-muted-foreground font-medium">{o.hint}</span>}
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
            {canAdd && (
              <CommandItem
                value={`new:${typed}`}
                onSelect={() => {
                  onChange(multiple ? [...value, typed] : [typed]);
                  setQuery('');
                }}
                className="py-1 text-xs"
              >
                <Plus className="h-3.5 w-3.5 flex-none" />
                Use “{typed}”
              </CommandItem>
            )}
          </CommandList>
        )}
      </Command>
    </div>
  );
}
