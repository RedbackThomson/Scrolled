import { useEffect, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { Icon } from '../core/Icon';

export interface NumberStepperProps {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  /** Short visible label inside the control, e.g. "Lvl" */
  label?: string;
  /** Names the field and its buttons for screen readers, e.g. "Level" */
  ariaLabel: string;
  disabled?: boolean;
  /** `sm` sits beside small buttons; `md` lines up with form fields. */
  size?: 'sm' | 'md';
}

const BOX_HEIGHT = { sm: 32, md: 38 } as const;

/** A number with − and + buttons for one-click changes; the number itself can be typed over. */
export function NumberStepper({
  value,
  onChange,
  min = -Infinity,
  max = Infinity,
  label,
  ariaLabel,
  disabled,
  size = 'sm',
}: NumberStepperProps) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);

  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  const commit = () => {
    const n = Number(text);
    if (text.trim() === '' || !Number.isFinite(n)) {
      setText(String(value));
      return;
    }
    const next = clamp(Math.round(n));
    setText(String(next));
    if (next !== value) onChange(next);
  };

  const step = (delta: number) => {
    const next = clamp(value + delta);
    if (next !== value) onChange(next);
  };

  const button = (delta: number) => (
    <button
      type="button"
      // Small and flat so the number leads; on touch screens the tap area grows
      // invisibly to 44px tall without drawing a bigger button.
      className="sc-focus-ring relative grid h-[22px] w-[22px] shrink-0 cursor-pointer place-items-center rounded-full text-[color:var(--text-2)] transition-colors before:absolute before:content-[''] hover:bg-[var(--surface-row-hover)] hover:text-[color:var(--text-1)] active:bg-[color-mix(in_oklab,var(--text-2)_22%,transparent)] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent [@media(pointer:coarse)]:before:-inset-x-[6px] [@media(pointer:coarse)]:before:-inset-y-[11px]"
      aria-label={`${delta < 0 ? 'Decrease' : 'Increase'} ${ariaLabel.toLowerCase()}`}
      disabled={disabled || (delta < 0 ? value <= min : value >= max)}
      onClick={() => step(delta)}
    >
      <Icon icon={delta < 0 ? Minus : Plus} size={12} />
    </button>
  );

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        height: BOX_HEIGHT[size],
        padding: label ? '0 6px 0 10px' : '0 6px',
        borderRadius: 999,
        background: 'var(--surface-sunken)',
        boxShadow: 'var(--shadow-input)',
        opacity: disabled ? 0.6 : 1,
      }}
    >
      {label && (
        <span style={{ font: '700 11px var(--font-body)', color: 'var(--text-2)' }}>{label}</span>
      )}
      {button(-1)}
      <input
        type="text"
        inputMode="numeric"
        aria-label={ariaLabel}
        value={text}
        disabled={disabled}
        onChange={(e) => {
          if (/^\d*$/.test(e.target.value)) setText(e.target.value);
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit();
          else if (e.key === 'ArrowUp') {
            e.preventDefault();
            step(1);
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            step(-1);
          }
        }}
        style={{
          width: `${Math.max(2, String(max === Infinity ? value : max).length) + 1}ch`,
          border: 'none',
          background: 'none',
          textAlign: 'center',
          padding: 0,
          font: '700 15px var(--font-body)',
          fontVariantNumeric: 'tabular-nums',
          color: 'var(--text-1)',
          outline: 'none',
        }}
      />
      {button(1)}
    </span>
  );
}
