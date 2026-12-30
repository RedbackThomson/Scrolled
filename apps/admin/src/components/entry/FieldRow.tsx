import { EditableField } from '@scrolled/design';
import {
  invalidReason,
  type ContentType,
  type EntryField,
  type ValueCorrection,
} from '@scrolled/game-db/db/content';
import { cap, isEmpty, showValue, type Value } from '@/lib/fieldDisplay';
import { FieldControl } from '@/components/entry/FieldControl';

export interface FieldEdit {
  field: string;
  value: Value | undefined;
  note: string;
}

export function FieldRow({
  type,
  field,
  fix,
  edit,
  onEdit,
  onChange,
  onSave,
  onCancel,
  onRevert,
}: {
  type: ContentType;
  field: EntryField;
  fix?: ValueCorrection;
  edit: FieldEdit | null;
  onEdit: () => void;
  onChange: (next: FieldEdit) => void;
  onSave: () => void;
  onCancel: () => void;
  onRevert: (id: string) => void;
}) {
  const editing = edit?.field === field.id;
  const shown = fix ? field.value : (field.shown ?? field.value);
  const error = editing
    ? edit.value === undefined
      ? `Enter a usable ${field.label}`
      : (invalidReason(field, edit.value) ?? undefined)
    : undefined;
  return (
    <div>
      <EditableField
        label={cap(field.label)}
        value={showValue(field, shown, field.display)}
        empty={isEmpty(shown) && !['jobs', 'equipJobs', 'elements'].includes(field.kind)}
        suffix={!isEmpty(shown) ? field.unit : undefined}
        editing={editing}
        onEdit={onEdit}
        onSave={onSave}
        onCancel={onCancel}
        error={error}
        changed={
          fix ? { was: showValue(field, fix.from), onRevert: () => onRevert(fix.id) } : undefined
        }
        note={
          editing
            ? { value: edit.note, onChange: (note) => onChange({ ...edit, note }) }
            : undefined
        }
      >
        {editing && (
          <FieldControl
            type={type}
            field={field}
            value={edit.value}
            display={field.display}
            onChange={(value) => onChange({ ...edit, value })}
          />
        )}
      </EditableField>
      {field.why && !fix && !editing && (
        <p className="text-muted-foreground -mt-0.5 mb-1 text-xs">{field.why}</p>
      )}
    </div>
  );
}
