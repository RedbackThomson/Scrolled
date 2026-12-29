import { UserPlus } from 'lucide-react';
import { Button, Logo } from '@scrolled/design';
import type { CharacterRecord } from '@/db/user';
import { useCharacterActions } from '@/hooks/useCharacters';
import { useCharacterEditor } from '@/stores/characterEditor';

/** The short, dismissible invitation shown instead of a character's section. */
export function CharacterPrompt({
  recent,
  onDismiss,
}: {
  /** The last character used, when the player chose to browse without one. */
  recent: CharacterRecord | null;
  onDismiss: () => void;
}) {
  const openAdd = useCharacterEditor((s) => s.openAdd);
  const { activate } = useCharacterActions();
  return (
    <section className="bg-card shadow-float flex flex-wrap items-center gap-4 rounded-[18px] px-[18px] py-4">
      <span className="shrink-0">
        <Logo size={52} wordmark={false} />
      </span>
      <div className="min-w-[200px] flex-1">
        <div className="font-display text-base font-semibold">
          {recent ? 'Pick up as a character' : 'Add your character'}
        </div>
        <p className="text-muted-foreground mt-0.5 text-[13px]">
          {recent
            ? `Switch back to ${recent.name} to see quests and training spots for their level.`
            : 'Save your class and level to see quests you can start and where to train.'}
        </p>
      </div>
      <div className="flex gap-2">
        {recent ? (
          <Button type="button" onClick={() => activate.mutate(recent.id)}>
            Use {recent.name}
          </Button>
        ) : (
          <Button type="button" icon={UserPlus} onClick={openAdd}>
            Add character
          </Button>
        )}
        <Button type="button" variant="ghost" onClick={onDismiss}>
          Not now
        </Button>
      </div>
    </section>
  );
}
