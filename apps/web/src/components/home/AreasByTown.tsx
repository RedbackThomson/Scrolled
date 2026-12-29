import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getDbClient } from '@/db';
import type { Features } from '@/hooks/useFeatures';
import { HomeSection } from './HomeSection';
import { popIn } from '@/lib/popIn';

/** The places on the game's own world map, each opening its maps. Absent without a world map. */
export function AreasByTown({ features }: { features: Features }) {
  const db = useMemo(() => getDbClient(), []);
  const q = useQuery({
    queryKey: ['db', 'world-map-areas'],
    queryFn: () => db.listWorldMapAreas(),
    enabled: features.hasMaps,
    staleTime: Infinity,
  });
  const areas = q.data ?? [];
  if (!features.hasMaps || areas.length === 0) return null;

  return (
    <HomeSection title="Areas by town">
      <ul className="flex flex-wrap gap-2">
        {areas.map((a, i) => (
          <li key={a.id} {...popIn(i)}>
            <Link
              to={`/maps?f_area=${encodeURIComponent(a.id)}`}
              className="bg-card shadow-float ease-spring sc-focus-ring inline-flex h-[38px] items-center gap-2 rounded-full py-0 pl-1.5 pr-3.5 text-[13.5px] font-bold transition-transform duration-300 hover:-translate-y-0.5"
              title={`${a.mapCount.toLocaleString()} ${a.mapCount === 1 ? 'map' : 'maps'} in ${a.name}`}
            >
              <span className="grid h-7 w-7 place-items-center rounded-full bg-[oklch(0.7_0.12_185/.18)] text-[oklch(0.56_0.14_185)]">
                <MapPin className="h-3.5 w-3.5" />
              </span>
              {a.name}
              <span className="text-muted-foreground font-semibold tabular-nums">
                {a.mapCount.toLocaleString()}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </HomeSection>
  );
}
