import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { MapPin } from 'lucide-react';
import { CountPill } from '@scrolled/design';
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
            <CountPill
              icon={MapPin}
              label={a.name}
              count={a.mapCount}
              title={`${a.mapCount.toLocaleString()} ${a.mapCount === 1 ? 'map' : 'maps'} in ${a.name}`}
              renderLink={(props) => (
                <Link to={`/maps?f_area=${encodeURIComponent(a.id)}`} {...props} />
              )}
            />
          </li>
        ))}
      </ul>
    </HomeSection>
  );
}
