import type { ReactNode } from 'react';
import { ProgressBar } from '@scrolled/design';
import type { QuestStartBlocker } from '@scrolled/game-db/db/types';
import { QuestLink } from '@/components/entity-links';
import { useJobsMap } from '@/hooks/useJobs';
import { useQuestStartBlocker } from '@/hooks/useQuestTicks';
import type { CharacterRecord } from '@/db/user';
import { CharacterMonogram } from './CharacterMonogram';

/** How far the active character is through a chain, and the step to do next. */
export function ChainProgress({
  character,
  done,
  total,
  next,
  firstOpen,
}: {
  character: CharacterRecord;
  done: number;
  total: number;
  next: { id: number; name: string } | null;
  /** The earliest unfinished step, explained when nothing can be started. */
  firstOpen: { id: number; name: string } | null;
}) {
  const blocker = useQuestStartBlocker(next ? null : (firstOpen?.id ?? null));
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
          {done >= total ? (
            'Every quest in this chain is done.'
          ) : firstOpen && blocker ? (
            <BlockedReason character={character} quest={firstOpen} blocker={blocker} />
          ) : (
            `${character.name} can't start the next step yet.`
          )}
        </p>
      )}
      <p className="text-muted-foreground text-xs">
        Ticking a quest also ticks the quests it needs.
      </p>
    </div>
  );
}

function BlockedReason({
  character,
  quest,
  blocker,
}: {
  character: CharacterRecord;
  quest: { id: number; name: string };
  blocker: QuestStartBlocker;
}) {
  const jobs = useJobsMap();
  const q = (
    <QuestLink id={quest.id} className="text-foreground font-semibold hover:underline">
      {quest.name}
    </QuestLink>
  );
  const pre = blocker.needsQuest && (
    <QuestLink id={blocker.needsQuest.id} className="text-foreground font-semibold hover:underline">
      {blocker.needsQuest.name}
    </QuestLink>
  );
  const level = blocker.needsLevel;
  let text: ReactNode;
  if (pre && level != null) {
    text = (
      <>
        To start {q}, {character.name} needs Lvl {level} and to finish {pre}.
      </>
    );
  } else if (pre) {
    text = (
      <>
        {character.name} needs to finish {pre} before {q}.
      </>
    );
  } else if (level != null) {
    text = (
      <>
        {character.name} needs Lvl {level} to start {q}.
      </>
    );
  } else if (blocker.overLevel != null) {
    text = (
      <>
        {q} is only open up to Lvl {blocker.overLevel}.
      </>
    );
  } else if (blocker.onlyForJobs) {
    const job = jobs.get(blocker.onlyForJobs[0]!);
    text = job ? (
      <>
        {q} is only for {job}.
      </>
    ) : (
      <>{q} is for another class.</>
    );
  } else if (blocker.ended) {
    text = <>{q} is no longer available.</>;
  } else {
    text = <>{q} has no NPC in the game to start it.</>;
  }
  return text;
}
