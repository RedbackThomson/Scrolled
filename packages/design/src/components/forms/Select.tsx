import { forwardRef, type SelectHTMLAttributes } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '../../lib/cn';
import { Icon } from '../core/Icon';
import {
  boxClass,
  CONTROL,
  Frame,
  HEIGHT,
  type FieldChrome,
  type TextFieldSize,
} from './TextField';

export interface SelectProps
  extends
    Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'>,
    Pick<FieldChrome, 'label' | 'hint' | 'error' | 'variant'> {
  /** sm 28px for dense rows, md 38px, lg 48px for touch */
  size?: TextFieldSize;
}

// The chevron sits as far in from the right edge as the text does from the
// left, and the select's own right padding keeps long options clear of it.
const PAD: Record<TextFieldSize, { field: string; text: string; chevron: number }> = {
  sm: { field: 'rounded-[8px] pr-1.5', text: 'pl-1.5 pr-6 sm:text-xs', chevron: 12 },
  md: { field: 'rounded-xl pr-3', text: 'pl-3 pr-9 sm:text-sm', chevron: 14 },
  lg: { field: 'rounded-[14px] pr-3.5', text: 'pl-3.5 pr-10', chevron: 16 },
};

/**
 * A dropdown styled like `TextField`. It wraps the native select, so keyboard
 * use, screen readers and the phone's own picker all behave as the platform
 * expects. `className` sizes the outer box.
 */
export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, hint, error, variant = 'default', size = 'md', className, style, children, ...props },
  ref,
) {
  const pad = PAD[size];
  return (
    <Frame label={label} hint={hint} error={error} className={className}>
      <span
        className={cn(
          boxClass(variant, !!error),
          'relative justify-end',
          HEIGHT[size],
          pad.field,
          props.disabled && 'opacity-60',
        )}
        style={style}
      >
        <select
          ref={ref}
          aria-invalid={error ? true : undefined}
          className={cn(
            CONTROL,
            'absolute inset-0 h-full cursor-pointer appearance-none disabled:opacity-100',
            pad.text,
          )}
          {...props}
        >
          {children}
        </select>
        <span aria-hidden className="pointer-events-none relative flex">
          <Icon icon={ChevronDown} size={pad.chevron} color="var(--text-2)" />
        </span>
      </span>
    </Frame>
  );
});
