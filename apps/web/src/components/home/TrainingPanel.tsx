import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Crosshair, Info, MapPin } from 'lucide-react';
import { getDbClient } from '@/db';
import type { TrainingMob, TrainingSpot } from '@/db';
import type { CharacterRecord } from '@/db/user';
import { EntityAvatar } from '@/components/entity-display/EntityAvatar';
import { MapLink, MobLink } from '@/components/entity-links';
import { characterListFilters } from '@/components/characters/characterFilters';
import { listHref } from '@/components/characters/characterListHref';
import { useServerProfile } from '@/hooks/useServerProfile';
import { Panel, ScoreBreakdown, ValueRow } from '@scrolled/design';

const SHOWN = 4;

export function TrainingPanel({ character }: { character: CharacterRecord }) {
  const client = useMemo(() => getDbClient(), []);
  const { profile, spawnRate } = useServerProfile();
  const expLevelsAbove = profile.systems.expLevelsAbove ?? null;
  const q = useQuery({
    queryKey: ['db', 'training-suggestions', character.level, expLevelsAbove, spawnRate],
    queryFn: () =>
      client.getTrainingSuggestions({
        level: character.level,
        expLevelsAbove,
        spawnRate,
        limit: SHOWN,
      }),
    placeholderData: (prev) => prev,
  });
  const data = q.data;
  const allHref = listHref(
    '/mobs',
    {
      ...characterListFilters('mob', character, { jobIds: new Set(), weaponTypes: null }),
      boss: { kind: 'range', min: 0, max: 0 },
    },
    { sort: 'expHp', dir: 'desc' },
  );

  return (
    <Panel
      className="min-w-0"
      variant="sunken"
      padding="12px 12px 8px"
      gap={8}
      icon={Crosshair}
      title="Where to train"
      subtitle={data ? `Lvl ${data.minLevel}–${data.maxLevel}` : undefined}
    >
      {data && data.spots.length === 0 && (
        <p className="text-muted-foreground px-1.5 py-2 text-sm">
          No mobs near this level spawn on a map you can farm.
        </p>
      )}
      <ul>
        {data?.spots.map((spot) => (
          <SpotRow key={spot.map?.id ?? `mob-${spot.mobs[0]!.id}`} spot={spot} grind={data.grind} />
        ))}
      </ul>
      <div className="text-muted-foreground flex items-start justify-between gap-2 px-1.5 pt-1.5 text-[11.5px]">
        <span className="flex items-start gap-1.5">
          <Info className="mt-px h-3.5 w-3.5 shrink-0" />
          Ranked by EXP for HP, against mobs near their level.
        </span>
        <Link
          to={allHref}
          className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-[color:var(--accent-text)] hover:underline"
        >
          All on Mobs <ArrowRight className="h-3 w-3" />
        </Link>
      </div>
    </Panel>
  );
}

function SpotRow({ spot, grind }: { spot: TrainingSpot; grind: boolean }) {
  const { applyExp, expRate } = useServerProfile();
  const lead = spot.mobs[0]!;
  const expFor = (m: TrainingMob) => applyExp(m.exp) ?? m.exp;
  const rated = expRate !== 1;
  return (
    <ValueRow
      leading={<EntityAvatar entity="mob" id={lead.id} size={32} alt={lead.name} />}
      title={
        <span className="flex min-w-0 gap-x-3 overflow-hidden">
          {spot.mobs.map((m) => (
            <span key={m.id} className="flex min-w-0 shrink items-baseline gap-1">
              <MobLink
                id={m.id}
                className="truncate hover:underline"
                triggerClassName="min-w-0 truncate"
              >
                {m.name}
              </MobLink>
              <span className="shrink-0 font-semibold text-[color:var(--text-2)]">
                Lvl {m.level}
              </span>
            </span>
          ))}
        </span>
      }
      subtitle={
        spot.map && (
          <span className="inline-flex max-w-full items-center gap-1">
            <MapPin aria-hidden className="h-3 w-3 shrink-0" />
            <MapLink id={spot.map.id} className="truncate hover:underline">
              {spot.map.name ?? `Map ${spot.map.id}`}
            </MapLink>
          </span>
        )
      }
      value={expFor(lead).toLocaleString()}
      valueLabel={rated ? `EXP per kill ×${expRate}` : 'EXP per kill'}
      detailsLabel={`Details for ${spot.mobs.map((m) => m.name).join(' and ')}`}
      details={
        <ScoreBreakdown
          title={spot.mobs.map((m) => m.name).join(' and ')}
          subtitle={spot.map ? `at ${spot.map.name ?? `Map ${spot.map.id}`}` : undefined}
          sections={[
            ...spot.mobs.map((m) => ({
              heading: spot.mobs.length > 1 ? `Mob: ${m.name}` : 'Mob',
              lead: `${m.name} gives more EXP for its HP than ${m.percentile}% of mobs near Lvl ${m.level}.`,
              rows: [
                {
                  label: rated ? `EXP per kill (×${expRate})` : 'EXP per kill',
                  value: expFor(m).toLocaleString(),
                },
                { label: 'HP', value: m.hp.toLocaleString() },
              ],
            })),
            ...(spot.map
              ? [
                  {
                    heading: 'Map',
                    lead:
                      spot.mobs.length > 1
                        ? grind
                          ? 'Where these mobs score highest for grinding.'
                          : 'Where these mobs spawn most.'
                        : grind
                          ? 'Where it scores highest for grinding.'
                          : 'Where it spawns most.',
                    rows: spot.mobs.flatMap((m) =>
                      m.killsPerMin === null
                        ? []
                        : [
                            {
                              label:
                                spot.mobs.length > 1
                                  ? `${m.name}: kills per minute (estimate)`
                                  : 'Kills per minute (estimate)',
                              value: `~${Math.round(m.killsPerMin).toLocaleString()}`,
                            },
                            {
                              label:
                                spot.mobs.length > 1 ? `${m.name}: spawn points` : 'Spawn points',
                              value: (m.spawns ?? 0).toLocaleString(),
                            },
                          ],
                    ),
                  },
                ]
              : []),
          ]}
        />
      }
    />
  );
}
