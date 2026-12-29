import { Fragment, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Crosshair, Info } from 'lucide-react';
import { getDbClient } from '@/db';
import type { TrainingSpot } from '@/db';
import type { CharacterRecord } from '@/db/user';
import { EntityAvatar } from '@/components/entity-display/EntityAvatar';
import { MapLink, MobLink } from '@/components/entity-links';
import { characterListFilters } from '@/components/characters/characterFilters';
import { listHref } from '@/components/characters/characterListHref';
import { useServerProfile } from '@/hooks/useServerProfile';
import { Panel, ScoreBreakdown, ScoreGauge, ValueRow } from '@scrolled/design';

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
      subtitle={
        data
          ? `Mobs at Lvl ${data.minLevel}–${data.maxLevel} · most EXP per HP for their level`
          : 'Most EXP per HP for their level'
      }
    >
      {data && data.spots.length === 0 && (
        <p className="text-muted-foreground px-1.5 py-2 text-sm">
          No mobs near this level spawn on a map you can farm.
        </p>
      )}
      <ul>
        {data?.spots.map((spot) => (
          <SpotRow key={spot.map?.id ?? `mob-${spot.mobs[0]!.id}`} spot={spot} />
        ))}
      </ul>
      <div className="text-muted-foreground flex items-start justify-between gap-2 px-1.5 pt-1.5 text-[11.5px]">
        <span className="flex items-start gap-1.5">
          <Info className="mt-px h-3.5 w-3.5 shrink-0" />
          {data?.grind === false
            ? 'Each map is where the mob spawns most.'
            : 'Each map is where the mob scores highest for grinding. Mobs too sparse to farm are left out.'}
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

function SpotRow({ spot }: { spot: TrainingSpot }) {
  const lead = spot.mobs[0]!;
  const headline = `Beats ${lead.percentile}% of mobs near Lvl ${lead.level} on EXP per HP`;
  return (
    <ValueRow
      leading={<EntityAvatar entity="mob" id={lead.id} size={32} alt={lead.name} />}
      title={
        spot.map ? (
          <MapLink
            id={spot.map.id}
            className="block truncate hover:underline"
            triggerClassName="block min-w-0"
          >
            {spot.map.name ?? `Map ${spot.map.id}`}
          </MapLink>
        ) : (
          <MobLink
            id={lead.id}
            className="block truncate hover:underline"
            triggerClassName="block min-w-0"
          >
            {lead.name}
          </MobLink>
        )
      }
      subtitle={spot.mobs.map((m, i) => (
        <Fragment key={m.id}>
          {i > 0 && ' · '}
          <MobLink id={m.id} className="hover:underline">
            {m.name}
          </MobLink>{' '}
          Lvl {m.level}
        </Fragment>
      ))}
      value={
        <ScoreGauge
          value={lead.percentile}
          label={headline}
          details={
            <ScoreBreakdown
              title={headline}
              rows={spot.mobs.flatMap((m) => [
                { label: m.name, value: `Beats ${m.percentile}%` },
                ...(m.killsPerMin !== null
                  ? [
                      {
                        label: 'Kills per minute',
                        value: Math.round(m.killsPerMin).toLocaleString(),
                      },
                      { label: 'Spawn points', value: (m.spawns ?? 0).toLocaleString() },
                    ]
                  : []),
              ])}
            />
          }
        />
      }
    />
  );
}
