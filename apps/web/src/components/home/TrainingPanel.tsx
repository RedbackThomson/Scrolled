import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Crosshair, Info } from 'lucide-react';
import { getDbClient } from '@/db';
import type { CharacterRecord } from '@/db/user';
import { EntityAvatar } from '@/components/entity-display/EntityAvatar';
import { MobLink } from '@/components/entity-links';
import { characterListFilters, mobLevelWindow } from '@/components/characters/characterFilters';
import { listHref } from '@/components/characters/characterListHref';
import { useServerProfile } from '@/hooks/useServerProfile';
import { HomePanel } from './HomePanel';

const SHOWN = 4;

export function TrainingPanel({ character }: { character: CharacterRecord }) {
  const client = useMemo(() => getDbClient(), []);
  const { applyExp } = useServerProfile();
  const range = mobLevelWindow(character.level);
  const q = useQuery({
    queryKey: ['db', 'training-suggestions', range.min, range.max],
    queryFn: () =>
      client.getTrainingSuggestions({ minLevel: range.min, maxLevel: range.max, limit: SHOWN }),
    placeholderData: (prev) => prev,
  });
  const mobs = q.data ?? [];
  const allHref = listHref(
    '/mobs',
    {
      ...characterListFilters('mob', character, { jobIds: new Set(), weaponTypes: null }),
      boss: { kind: 'range', min: 0, max: 0 },
    },
    { sort: 'expHp', dir: 'desc' },
  );

  return (
    <HomePanel
      icon={Crosshair}
      title="Where to train"
      subtitle={`Mobs at Lvl ${range.min}–${range.max} · most EXP per HP`}
    >
      {q.data && mobs.length === 0 && (
        <p className="text-muted-foreground px-1.5 py-2 text-sm">
          No mobs near this level spawn on a known map.
        </p>
      )}
      <ul>
        {mobs.map((m) => {
          const exp = applyExp(m.exp) ?? m.exp;
          return (
            <li
              key={m.id}
              className="flex items-center gap-2.5 rounded-xl px-1.5 py-[7px] hover:bg-[var(--surface-row-hover)]"
            >
              <EntityAvatar entity="mob" id={m.id} size={32} alt={m.name} />
              <div className="min-w-0 flex-1">
                <MobLink
                  id={m.id}
                  className="block truncate text-[13.5px] font-bold hover:underline"
                  triggerClassName="block min-w-0"
                >
                  {m.name}
                </MobLink>
                <div className="text-muted-foreground truncate text-xs">
                  Lvl {m.level}
                  {m.maps.length > 0 &&
                    ` · ${m.maps.map((x) => x.name ?? `Map ${x.id}`).join(', ')}`}
                </div>
              </div>
              <span className="shrink-0 text-right text-[13px] font-bold tabular-nums">
                {(exp / m.hp).toLocaleString(undefined, { maximumFractionDigits: 3 })}
                <small className="text-muted-foreground block text-[10.5px] font-semibold">
                  EXP per HP
                </small>
              </span>
            </li>
          );
        })}
      </ul>
      <div className="text-muted-foreground flex items-start justify-between gap-2 px-1.5 pt-1.5 text-[11.5px]">
        <span className="flex items-start gap-1.5">
          <Info className="mt-px h-3.5 w-3.5 shrink-0" />
          Ignores bosses and the EXP penalty for mobs far from your level.
        </span>
        <Link
          to={allHref}
          className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-[color:var(--accent-text)] hover:underline"
        >
          All on Mobs <ArrowRight className="h-3 w-3" />
        </Link>
      </div>
    </HomePanel>
  );
}
