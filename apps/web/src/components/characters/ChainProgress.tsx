import { ProgressBar } from '@scrolled/design';
import { QuestLink } from '@/components/entity-links';
import type { CharacterRecord } from '@/db/user';
import { CharacterMonogram } from './CharacterMonogram';

/** How far the active character is through a chain, and the step to do next. */
export function ChainProgress({
  character,
  done,
  total,
  next,
}: {
  character: CharacterRecord;
  done: number;
  total: number;
  next: { id: number; name: string } | null;
}) {
  return (
    <div className="bg-card shadow-float space-y-2 rounded-[16px] px-4 py-3">
      <div className="flex items-center gap-2.5">
        <CharacterMonogram character={character} size={24} />
        <span className="text-sm font-semibold">{character.name}</span>
        <div className="ml-auto w-56 max-w-[50%]">
          <ProgressBar value={done} max={total} label={`${done} of ${total} done`} />
        </div>
      </div>
      {next ? (
        <p className="text-sm">
          Next:{' '}
          <QuestLink
            id={next.id}
            className="font-bold text-[color:var(--accent-text)] hover:underline"
          >
            {next.name}
          </QuestLink>
        </p>
      ) : (
        <p className="text-muted-foreground text-sm">
          {done >= total
            ? 'Every quest in this chain is done.'
            : `${character.name} can't start the next step yet.`}
        </p>
      )}
      <p className="text-muted-foreground text-xs">
        Ticking a quest also ticks the quests it needs.
      </p>
    </div>
  );
}
