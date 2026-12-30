import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Sparkles, Store } from 'lucide-react';
import { ValueRow } from '@scrolled/design';
import { DetailListSection } from '@/components/layout/DetailListSection';
import { EntityRow } from '@/components/entity-display/EntityRow';
import { EntityLink } from '@/components/entity-links/EntityLink';
import { getDbClient } from '@/db';
import { shopPriceLabel } from '@/lib/shopPrice';

const ADDED = 'Added by the dataset’s author.';

/**
 * Shops and named sources a rules file adds for an item. Both sections stay
 * away when there is nothing to show, so a site without a rules file is unchanged.
 */
export function ItemSourcesSections({ id }: { id: number }) {
  const client = useMemo(() => getDbClient(), []);
  const soldBy = useQuery({
    queryKey: ['db', 'item', id, 'sold-by'],
    queryFn: () => client.getItemSoldBy(id),
  });
  const sources = useQuery({
    queryKey: ['db', 'item', id, 'named-sources'],
    queryFn: () => client.getItemNamedSources(id),
  });
  return (
    <>
      {soldBy.data && soldBy.data.length > 0 && (
        <DetailListSection icon={Store} title="Sold by" count={soldBy.data.length} note={ADDED}>
          {soldBy.data.map((s) => (
            <EntityRow
              key={s.npcId}
              entity="npc"
              id={s.npcId}
              name={s.name}
              subtitle={s.note}
              meta={shopPriceLabel(s.price)}
            />
          ))}
        </DetailListSection>
      )}
      {sources.data && sources.data.length > 0 && (
        <DetailListSection
          icon={Sparkles}
          title="Other sources"
          count={sources.data.length}
          note={ADDED}
        >
          {sources.data.map((s) => (
            <ValueRow
              key={s.sourceId}
              title={s.name}
              subtitle={
                s.npc || s.map || s.note ? (
                  <>
                    {s.npc && (
                      <>
                        From{' '}
                        <EntityLink entity="npc" id={s.npc.id}>
                          {s.npc.name}
                        </EntityLink>{' '}
                      </>
                    )}
                    {s.map && (
                      <>
                        At{' '}
                        <EntityLink entity="map" id={s.map.id}>
                          {s.map.name}
                        </EntityLink>{' '}
                      </>
                    )}
                    {s.note}
                  </>
                ) : undefined
              }
              value={s.chance != null ? `${s.chance}%` : undefined}
              valueLabel={s.chance != null ? 'chance' : undefined}
            />
          ))}
        </DetailListSection>
      )}
    </>
  );
}
