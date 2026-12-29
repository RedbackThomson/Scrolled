import { useState } from 'react';
import type { CharacterRecord } from '@/db/user';
import { ConfirmDialog } from '@/components/collections/ConfirmDialog';
import { useCharacterActions } from '@/hooks/useCharacters';
import { useCharacterEditor } from '@/stores/characterEditor';
import { showToast } from '@/stores/toasts';
import { CharacterEditorDialog } from './CharacterEditorDialog';

/** One editor for the whole app, so the header, home and palette can all open it. */
export function CharacterEditorHost() {
  const editing = useCharacterEditor((s) => s.editing);
  const close = useCharacterEditor((s) => s.close);
  const [deleting, setDeleting] = useState<CharacterRecord | null>(null);

  return (
    <>
      <CharacterEditorDialog
        open={editing !== undefined}
        character={editing}
        onClose={close}
        onDelete={(c) => {
          close();
          setDeleting(c);
        }}
      />
      <DeleteCharacterDialog character={deleting} onClose={() => setDeleting(null)} />
    </>
  );
}

export function DeleteCharacterDialog({
  character,
  onClose,
}: {
  character: CharacterRecord | null;
  onClose: () => void;
}) {
  const { remove } = useCharacterActions();
  return (
    <ConfirmDialog
      open={character !== null}
      title={`Delete ${character?.name ?? ''}?`}
      message="Their class, level, stats and finished quests will be removed. Your other characters are untouched."
      confirmLabel="Delete"
      pending={remove.isPending}
      onConfirm={() => {
        if (!character) return;
        remove.mutate(character.id, {
          onSuccess: () => {
            showToast({ message: `Deleted ${character.name}` });
            onClose();
          },
        });
      }}
      onClose={onClose}
    />
  );
}
