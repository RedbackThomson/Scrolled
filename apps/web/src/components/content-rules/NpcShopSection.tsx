import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Store } from 'lucide-react';
import { DetailListSection } from '@/components/layout/DetailListSection';
import { EntityRow } from '@/components/entity-display/EntityRow';
import { ListSortControl } from '@/components/common/ListSortControl';
import { getDbClient } from '@/db';
import { useListSort } from '@/hooks/useListSort';
import { shopPriceLabel, shopPriceSort } from '@/lib/shopPrice';

/** What an NPC sells, from the rules file. Absent when the NPC sells nothing. */
export function NpcShopSection({ id }: { id: number }) {
  const client = useMemo(() => getDbClient(), []);
  const shop = useQuery({
    queryKey: ['db', 'npc', id, 'shop'],
    queryFn: () => client.getNpcShop(id),
  });
  const sort = useListSort(shop.data, [
    { id: 'price', label: 'Price', get: (o) => shopPriceSort(o.price) },
    { id: 'name', label: 'Item name', get: (o) => o.name },
  ]);
  if (!shop.data || shop.data.length === 0) return null;
  return (
    <DetailListSection
      icon={Store}
      title="Sells"
      count={shop.data.length}
      note="Added by the dataset’s author."
      action={
        <ListSortControl fields={sort.fieldOptions} value={sort.sort} onChange={sort.setSort} />
      }
    >
      {sort.sorted.map((o) => (
        <EntityRow
          key={o.itemId}
          entity={o.entity}
          id={o.itemId}
          name={o.name}
          subtitle={o.note}
          meta={shopPriceLabel(o.price)}
        />
      ))}
    </DetailListSection>
  );
}
