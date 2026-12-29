import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Info, ScrollText } from 'lucide-react';
import { Chip, Panel, SlotTile, TickButton, ValueRow } from '@scrolled/design';
import { getDbClient } from '@/db';
import type { CharacterRecord } from '@/db/user';
import { QuestLink } from '@/components/entity-links';
import { ExpValue } from '@/components/entity-display/ExpValue';
import { characterListFilters, questLevelWindow } from '@/components/characters/characterFilters';
import { listHref } from '@/components/characters/characterListHref';
import { useJobsMap } from '@/hooks/useJobs';
import { useQuestTicks } from '@/hooks/useQuestTicks';

const SHOWN = 5;

function nowStamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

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
        now: nowStamp(),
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
      subtitle={`Lvl ${window.min}–${window.max} · ready to start · most EXP first`}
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
            subtitle={`${s.requiredLevel != null ? `Lvl ${s.requiredLevel}` : 'Any level'}${s.startNpcName ? ` · ${s.startNpcName}` : ''}`}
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
        <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-2 px-1.5 pt-1.5 text-[11.5px]">
          <span>
            {data.lockedCount > 0 &&
              `${data.lockedCount.toLocaleString()} more ${data.lockedCount === 1 ? 'needs' : 'need'} an earlier quest first.`}
          </span>
          <Link
            to={allHref}
            className="inline-flex items-center gap-1 text-xs font-bold text-[color:var(--accent-text)] hover:underline"
          >
            All on Quests <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      )}
      {data && data.leftOut.length > 0 && (
        <div className="text-muted-foreground px-1.5 pt-1.5 text-[11.5px]">
          <p className="flex items-start gap-1.5">
            <Info className="mt-px h-3.5 w-3.5 shrink-0" />
            <span>
              {data.leftOut.length.toLocaleString()} left out because their start NPC isn&apos;t on
              any map or they&apos;ve ended.{' '}
              <button
                type="button"
                className="sc-focus-ring rounded font-bold text-[color:var(--accent-text)] hover:underline"
                aria-expanded={showLeftOut}
                onClick={() => setShowLeftOut((v) => !v)}
              >
                {showLeftOut ? 'Hide them' : 'Show them'}
              </button>
            </span>
          </p>
          {showLeftOut && (
            <ul className="mt-1.5 max-h-40 space-y-0.5 overflow-y-auto pl-5">
              {data.leftOut.map((l) => (
                <li key={l.id}>
                  <QuestLink id={l.id} className="hover:underline">
                    {l.name}
                  </QuestLink>{' '}
                  · {l.reason === 'ended' ? 'ended' : 'start NPC not on a map'}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Panel>
  );
}
