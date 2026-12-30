import type { KeyboardEvent, ReactNode } from 'react';
import { Pencil, RotateCcw } from 'lucide-react';
import { Button } from '../core/Button';
import { IconButton } from '../core/IconButton';
import { TextField } from '../forms/TextField';

export interface EditableFieldProps {
  label: ReactNode;
  /** The value as read; ignored while `empty` */
  value?: ReactNode;
  /** No value is set, which reads differently from zero */
  empty?: boolean;
  /** Shown before an edit, beside the value, e.g. a unit */
  suffix?: ReactNode;
  editing: boolean;
  onEdit: () => void;
  onSave: () => void;
  onCancel: () => void;
  /** The control shown while editing */
  children?: ReactNode;
  /** Blocks saving and explains why */
  error?: string;
  /** Set when the value differs from the original */
  changed?: { was: ReactNode; onRevert: () => void };
  /** An optional note saved with the change */
  note?: { value: string; onChange: (next: string) => void; placeholder?: string };
  /** Read-only rows keep the layout without the edit affordance */
  readOnly?: boolean;
}

/**
 * A label and value that turns into its own control in place, for correcting
 * one stored value at a time. Enter saves and Escape cancels.
 */
export function EditableField({
  label,
  value,
  empty,
  suffix,
  editing,
  onEdit,
  onSave,
  onCancel,
  children,
  error,
  changed,
  note,
  readOnly,
}: EditableFieldProps) {
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onCancel();
    }
    if (e.key === 'Enter' && !(e.target instanceof HTMLTextAreaElement) && !error) {
      e.preventDefault();
      onSave();
    }
  };
  const shown = empty ? (
    <span className="text-muted-foreground font-medium italic">None</span>
  ) : (
    <span>
      {value}
      {suffix && <span className="text-muted-foreground ml-1 font-medium">{suffix}</span>}
    </span>
  );

  if (editing) {
    return (
      <div
        role="group"
        aria-label={typeof label === 'string' ? `Edit ${label}` : undefined}
        className="bg-muted -mx-2 flex flex-col gap-2 rounded-xl px-2 py-2"
        onKeyDown={onKeyDown}
      >
        <div className="text-muted-foreground text-xs font-semibold">{label}</div>
        {children}
        {error && <div className="text-xs font-semibold text-[var(--danger)]">{error}</div>}
        {note && (
          <TextField
            size="sm"
            variant="sunken"
            aria-label="Note"
            placeholder={note.placeholder ?? 'How do you know? (optional)'}
            value={note.value}
            onChange={(e) => note.onChange(e.target.value)}
          />
        )}
        <div className="flex justify-end gap-1.5">
          <Button size="sm" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button size="sm" onClick={onSave} disabled={!!error}>
            Save
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="group flex min-h-8 items-center gap-2 py-0.5">
      <div className="text-muted-foreground max-w-[45%] shrink-0 text-[12.5px] font-semibold">
        {label}
      </div>
      <div className="flex min-w-0 flex-1 items-center justify-end gap-1 text-right text-[13px] font-semibold">
        {readOnly ? (
          shown
        ) : (
          <button
            type="button"
            onClick={onEdit}
            className="sc-focus-ring hover:bg-accent inline-flex min-w-0 items-center gap-1.5 rounded-lg px-1.5 py-0.5 text-right"
          >
            <span className="min-w-0 break-words">{shown}</span>
            <Pencil
              aria-hidden
              className="text-muted-foreground h-3 w-3 flex-none opacity-0 transition-opacity group-hover:opacity-100"
            />
          </button>
        )}
        {changed && (
          <>
            <span className="text-muted-foreground whitespace-nowrap text-xs font-medium">
              was {changed.was}
            </span>
            <IconButton
              icon={RotateCcw}
              label="Revert"
              variant="ghost"
              size={24}
              onClick={changed.onRevert}
            />
          </>
        )}
      </div>
    </div>
  );
}
