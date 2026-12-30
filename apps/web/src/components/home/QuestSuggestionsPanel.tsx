import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, ScrollText, UserRound } from 'lucide-react';
import { Chip, Panel, SlotTile, TickButton, ValueRow } from '@scrolled/design';
import { getDbClient } from '@/db';
import type { CharacterRecord } from '@/db/user';
import { QuestLink } from '@/components/entity-links';
import { ExpValue } from '@/components/entity-display/ExpValue';
import { characterListFilters, questLevelWindow } from '@/components/characters/characterFilters';
import { listHref } from '@/components/characters/characterListHref';
import { useJobsMap } from '@/hooks/useJobs';
import { useQuestTicks } from '@/hooks/useQuestTicks';
import { questDateNow } from '@/lib/questTiming';

const SHOWN = 5;

export function QuestSuggestionsPanel({ character }: { character: CharacterRecord }) {
  const client = useMemo(() => getDbClient(), []);
  const jobs = useJobsMap();
  const { done, toggle } = useQuestTicks();
  const [showLeftOut, setShowLeftOut] = useState(false);
  const window = questLevelWindow(character.level);
  const jobId = character.jobId != null && jobs.has(character.jobId) ? character.jobId : null;
  const doneIds = useMemo(() => [...done].sort((a, b) => a - b), [done]);

  const q = useQuery({
    queryKey: ['db', 'quest-suggestions', character.level, jobId, doneIds],
    queryFn: () =>
      client.getQuestSuggestions({
        level: character.level,
        minLevel: window.min,
        jobId,
        doneIds,
        now: questDateNow(),
        limit: SHOWN,
      }),
    placeholderData: (prev) => prev,
  });

  const allHref = listHref(
    '/quests',
    characterListFilters('quest', character, { jobIds: new Set(jobs.keys()), weaponTypes: null }),
    { sort: 'rewardExp', dir: 'desc' },
  );
  const data = q.data;

  return (
    <Panel
      className="min-w-0"
      variant="sunken"
      padding="12px 12px 8px"
      gap={8}
      icon={ScrollText}
      title="Quests to start"
      subtitle={`Lvl ${window.min}–${window.max}`}
    >
      {data && data.quests.length === 0 && (
        <p className="text-muted-foreground px-1.5 py-2 text-sm">
          Nothing to start right now. Tick quests you&apos;ve finished to open the next steps.
        </p>
      )}
      <ul>
        {data?.quests.map((s) => (
          <ValueRow
            key={s.id}
            leading={<SlotTile icon={ScrollText} hue={295} size={32} />}
            title={
              <>
                <QuestLink
                  id={s.id}
                  className="block truncate hover:underline"
                  triggerClassName="min-w-0"
                >
                  {s.name}
                </QuestLink>
                {s.nextInChain && <Chip tone="accent">Next in chain</Chip>}
              </>
            }
            subtitle={
              <span className="flex min-w-0 items-center gap-3">
                <span className="shrink-0">
                  {s.requiredLevel != null ? `Lvl ${s.requiredLevel}` : 'Any level'}
                </span>
                {s.startNpcName && (
                  <span className="inline-flex min-w-0 items-center gap-1">
                    <UserRound aria-label="Start NPC" className="h-3 w-3 shrink-0" />
                    <span className="truncate">{s.startNpcName}</span>
                  </span>
                )}
              </span>
            }
            value={s.rewardExp ? <ExpValue exp={s.rewardExp} /> : undefined}
            valueLabel="EXP"
            trailing={
              <TickButton
                checked={done.has(s.id)}
                label={`Mark ${s.name} done`}
                onChange={() => toggle(s.id, s.name)}
              />
            }
          />
        ))}
      </ul>
      {data && (
        <div className="text-muted-foreground space-y-1 px-1.5 pt-1.5 text-[11.5px]">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate">
              {data.lockedCount > 0 &&
                `${data.lockedCount.toLocaleString()} more ${data.lockedCount === 1 ? 'needs' : 'need'} an earlier quest`}
            </span>
            <Link
              to={allHref}
              className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-[color:var(--accent-text)] hover:underline"
            >
              All on Quests <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          {data.leftOut.length > 0 && (
            <div className="flex items-center justify-between gap-2">
              <span className="truncate">
                {data.leftOut.length.toLocaleString()} more may be unavailable
              </span>
              <button
                type="button"
                className="sc-focus-ring shrink-0 rounded text-xs font-bold text-[color:var(--accent-text)] hover:underline"
                aria-expanded={showLeftOut}
                aria-controls="quest-left-out"
                onClick={() => setShowLeftOut((v) => !v)}
              >
                {showLeftOut ? 'Hide' : 'Show'}
              </button>
            </div>
          )}
          {showLeftOut && data.leftOut.length > 0 && (
            <div id="quest-left-out" className="pt-1">
              <p>
                Their start NPC isn&apos;t on any map, or they&apos;ve ended. A script may still
                place the NPC for some of them.
              </p>
              <ul className="mt-1.5 max-h-40 space-y-0.5 overflow-y-auto">
                {data.leftOut.map((l) => (
                  <li key={l.id} className="flex items-baseline justify-between gap-3">
                    <QuestLink id={l.id} className="truncate hover:underline">
                      {l.name}
                    </QuestLink>
                    <span className="shrink-0">
                      {l.reason === 'ended' ? 'Ended' : 'No start NPC on a map'}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}
