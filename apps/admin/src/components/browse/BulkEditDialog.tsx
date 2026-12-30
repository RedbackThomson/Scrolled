import { useState } from 'react';
import {
  Button,
  ChoiceList,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  TextField,
} from '@scrolled/design';
import {
  CONTENT_TYPE_DEFS,
  EDIT_FIELDS,
  invalidReason,
  type ContentType,
} from '@scrolled/game-db/db/content';
import { getAdmin } from '@/lib/client';
import { setValue } from '@/lib/edits';
import { cap, type Value } from '@/lib/fieldDisplay';
import { plural } from '@/lib/text';
import { useDraft } from '@/stores/draft';
import { useUi } from '@/stores/ui';
import { FieldControl } from '@/components/entry/FieldControl';

/** Names and descriptions differ per entry, so setting one for many makes no sense. */
const ONE_EACH = new Set(['name', 'description']);

/** Sets one field to the same value on every selected entry, as one step to undo. */
export function BulkEditDialog({
  type,
  ids,
  onClose,
}: {
  type: ContentType;
  ids: number[] | null;
  onClose: () => void;
}) {
  const change = useDraft((s) => s.change);
  const notify = useUi((s) => s.notify);
  const [fieldId, setFieldId] = useState<string | null>(null);
  const [value, setValueDraft] = useState<Value | undefined>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const fields = EDIT_FIELDS[type].filter((f) => !ONE_EACH.has(f.id));
  const field = fields.find((f) => f.id === fieldId);
  const error =
    field && (value === undefined ? `Enter a usable ${field.label}` : invalidReason(field, value));
  const def = CONTENT_TYPE_DEFS[type];

  const close = () => {
    setFieldId(null);
    setValueDraft(null);
    setNote('');
    onClose();
  };
  const save = async () => {
    if (!field || !ids || error || value === undefined) return;
    setBusy(true);
    try {
      const rows = await getAdmin().editValues(type, ids, field.id);
      change((f) =>
        rows.reduce(
          (acc, r) =>
            setValue(
              acc,
              type,
              { id: r.id, name: r.name },
              field.id,
              r.value,
              value,
              note.trim() || undefined,
            ),
          f,
        ),
      );
      notify(`Set ${field.label} on ${plural(rows.length, def.one, def.many)}`, true);
      close();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={!!ids} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-w-[460px]">
        <DialogHeader>
          <div className="flex flex-col gap-0.5">
            <DialogTitle>Edit {plural(ids?.length ?? 0, def.one, def.many)}</DialogTitle>
            <DialogDescription>
              Choose a field and the value every one of them should have.
            </DialogDescription>
          </div>
        </DialogHeader>
        <DialogBody className="flex max-h-[60vh] flex-col gap-3 overflow-auto">
          <ChoiceList
            label="Field"
            options={fields.map((f) => ({ value: f.id, label: cap(f.label), group: f.group }))}
            value={fieldId ? [fieldId] : []}
            onChange={(next) => {
              const id = next[0] ?? null;
              setFieldId(id);
              const f = fields.find((x) => x.id === id);
              setValueDraft(f?.kind === 'bool' ? 1 : null);
            }}
            emptyLabel="No field chosen"
            placeholder="Search fields"
          />
          {field && (
            <>
              <FieldControl
                key={field.id}
                type={type}
                field={field}
                value={value}
                onChange={setValueDraft}
              />
              {error && <div className="text-xs font-semibold text-[var(--danger)]">{error}</div>}
              <TextField
                size="sm"
                aria-label="Note"
                placeholder="How do you know? (optional)"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={!field || !!error || busy}>
            Set on {plural(ids?.length ?? 0, def.one, def.many)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
