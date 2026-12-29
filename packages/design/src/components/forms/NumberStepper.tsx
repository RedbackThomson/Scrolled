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
}

/** A number with − and + buttons for one-click changes; the number itself can be typed over. */
export function NumberStepper({
  value,
  onChange,
  min = -Infinity,
  max = Infinity,
  label,
  ariaLabel,
  disabled,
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
      className="sc-focus-ring"
      aria-label={`${delta < 0 ? 'Decrease' : 'Increase'} ${ariaLabel.toLowerCase()}`}
      disabled={disabled || (delta < 0 ? value <= min : value >= max)}
      onClick={() => step(delta)}
      style={{
        width: 30,
        height: 30,
        borderRadius: 999,
        border: 'none',
        padding: 0,
        display: 'grid',
        placeItems: 'center',
        background: 'var(--surface-card)',
        color: 'var(--text-1)',
        boxShadow: 'var(--shadow-btn-secondary)',
        cursor: 'pointer',
      }}
    >
      <Icon icon={delta < 0 ? Minus : Plus} size={15} />
    </button>
  );

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        padding: 3,
        borderRadius: 999,
        background: 'var(--surface-sunken)',
        boxShadow: 'var(--shadow-input)',
        opacity: disabled ? 0.6 : 1,
      }}
    >
      {label && (
        <span
          style={{
            padding: '0 2px 0 8px',
            font: '700 11px var(--font-body)',
            color: 'var(--text-2)',
          }}
        >
          {label}
        </span>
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
          width: `${Math.max(2, String(max === Infinity ? value : max).length) + 1.5}ch`,
          border: 'none',
          background: 'none',
          textAlign: 'center',
          font: '700 15px var(--font-body)',
          color: 'var(--text-1)',
          outline: 'none',
        }}
      />
      {button(1)}
    </span>
  );
}
