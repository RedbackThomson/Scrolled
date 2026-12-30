import { useState } from 'react';
import { X } from 'lucide-react';
import { TextField, type TextFieldProps } from './TextField';

export interface NumberFieldProps extends Omit<
  TextFieldProps,
  'value' | 'onChange' | 'type' | 'min' | 'max' | 'error'
> {
  /** `null` is no value, which is different from zero */
  value: number | null;
  /** `undefined` while the text isn't a usable number */
  onChange: (next: number | null | undefined) => void;
  min?: number;
  max?: number;
  /** Allow fractions */
  decimal?: boolean;
  /** Offer a button that clears the value */
  clearable?: boolean;
  unit?: string;
}

function parse(text: string, decimal: boolean, min?: number, max?: number) {
  const t = text.trim().replace(/,/g, '');
  if (t === '') return { value: null };
  const n = Number(t);
  if (!Number.isFinite(n)) return { error: 'Enter a number' };
  if (!decimal && !Number.isInteger(n)) return { error: 'Enter a whole number' };
  if ((min !== undefined && n < min) || (max !== undefined && n > max)) {
    return { error: `Enter a number from ${min?.toLocaleString()} to ${max?.toLocaleString()}` };
  }
  return { value: n };
}

/** A typed number with limits, where an empty field means no value. */
export function NumberField({
  value,
  onChange,
  min,
  max,
  decimal = false,
  clearable = false,
  unit,
  ...rest
}: NumberFieldProps) {
  const [text, setText] = useState(value == null ? '' : String(value));
  const parsed = parse(text, decimal, min, max);
  const set = (next: string) => {
    setText(next);
    const p = parse(next, decimal, min, max);
    onChange(p.error ? undefined : p.value);
  };
  return (
    <TextField
      {...rest}
      inputMode={decimal ? 'decimal' : 'numeric'}
      value={text}
      error={parsed.error}
      placeholder={rest.placeholder ?? (clearable ? 'None' : undefined)}
      onChange={(e) => set(e.target.value)}
      trailing={
        <span className="flex items-center gap-1">
          {unit && <span className="text-muted-foreground text-xs">{unit}</span>}
          {clearable && text !== '' && (
            <button
              type="button"
              aria-label="Clear"
              onClick={() => set('')}
              className="sc-focus-ring text-muted-foreground hover:text-foreground rounded"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </span>
      }
    />
  );
}
