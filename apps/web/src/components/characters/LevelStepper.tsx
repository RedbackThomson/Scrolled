import { useEffect, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { NumberStepper, SavedTick } from '@scrolled/design';
import { MAX_CHARACTER_LEVEL, MIN_CHARACTER_LEVEL, type CharacterRecord } from '@/db/user';
import { useCharacterActions } from '@/hooks/useCharacters';
import { showToast } from '@/stores/toasts';

/** Pause after the last save before the tick shows, so quick clicks end in one tick. */
const SETTLE_MS = 350;

/**
 * Saves on every click, so a stale level is one click from fixed. A tick beside
 * it confirms the save; a failed save says so in a toast.
 */
export function LevelStepper({
  character,
  tickSide = 'start',
}: {
  character: CharacterRecord;
  /** The side away from neighbouring content, so the empty slot never indents the box. */
  tickSide?: 'start' | 'end';
}) {
  const { update } = useCharacterActions();
  const pending = useRef(0);
  const settle = useRef<number | undefined>(undefined);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  useEffect(() => () => window.clearTimeout(settle.current), []);

  const save = (level: number) => {
    window.clearTimeout(settle.current);
    setSavedAt(null);
    pending.current += 1;
    update
      .mutateAsync({ id: character.id, patch: { level } })
      .then(() => {
        if (pending.current > 1) return;
        settle.current = window.setTimeout(() => setSavedAt(Date.now()), SETTLE_MS);
      })
      .catch(() =>
        showToast({
          icon: AlertTriangle,
          message: `Couldn't save ${character.name}'s level. Try again.`,
        }),
      )
      .finally(() => {
        pending.current -= 1;
      });
  };

  return (
    <span
      className={`inline-flex items-center gap-2 ${tickSide === 'end' ? 'flex-row-reverse' : ''}`}
    >
      <SavedTick savedAt={savedAt} label="Level saved" />
      <NumberStepper
        label="Lvl"
        ariaLabel={`${character.name}'s level`}
        value={character.level}
        min={MIN_CHARACTER_LEVEL}
        max={MAX_CHARACTER_LEVEL}
        onChange={save}
      />
    </span>
  );
}
