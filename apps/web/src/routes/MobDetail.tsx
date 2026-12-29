import { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  BookOpen,
  Copy,
  Crown,
  Map as MapIcon,
  MapPin,
  Package,
  ScrollText,
  Wand2,
} from 'lucide-react';
import { DetailHeader } from '@/components/layout/DetailHeader';
import { Chip, InfoRow, SectionHeader, StatTile } from '@scrolled/design';
import { DetailListSection } from '@/components/layout/DetailListSection';
import {
  DetailPageLayout,
  DetailPageError,
  DetailPageLoading,
  DetailPageNotFound,
  InfoSection,
  SourceSection,
} from '@/components/layout/DetailPageLayout';
import { EntityAvatar } from '@/components/entity-display/EntityAvatar';
import { EntityRow } from '@/components/entity-display/EntityRow';
import { ExpValue } from '@/components/entity-display/ExpValue';
import { ListSortControl } from '@/components/common/ListSortControl';
import { CollectionBadgeStrip } from '@/components/collections';
import { useDetailPalette } from '@/components/command-palette/useDetailPalette';
import { usePageTitle } from '@/hooks/usePageTitle';
import type { CommandItem } from '@/components/command-palette/types';
import { getDbClient } from '@/db';
import { useFeatures } from '@/hooks/useFeatures';
import { useListSort } from '@/hooks/useListSort';
import { useShowEntityIds } from '@/stores/showEntityIds';
import { MobElementsSection } from '@/components/entity-display/MobElementsSection';
import { MobCalculatedSection } from '@/components/entity-display/MobCalculatedSection';
import { inventoryCategoryOf } from '@scrolled/game-db/domain/itemCategory';

export default function MobDetail() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const client = useMemo(() => getDbClient(), []);
  const features = useFeatures();
  const showIds = useShowEntityIds((s) => s.enabled);

  const mobQ = useQuery({
    queryKey: ['db', 'mob', id],
    queryFn: () => client.getMob(id),
    enabled: Number.isFinite(id),
  });
  const questsQ = useQuery({
    queryKey: ['db', 'mob', id, 'quests'],
    queryFn: () => client.getMobQuests(id),
    enabled: Number.isFinite(id) && features.hasQuests,
  });
  const dropsQ = useQuery({
    queryKey: ['db', 'mob', id, 'drops'],
    queryFn: () => client.getMobDrops(id),
    enabled: Number.isFinite(id),
  });
  const mapsQ = useQuery({
    queryKey: ['db', 'mob', id, 'maps'],
    queryFn: () => client.getMobMaps(id),
    enabled: Number.isFinite(id) && features.hasMaps,
  });
  const bookMapsQ = useQuery({
    queryKey: ['db', 'mob', id, 'book-maps'],
    queryFn: () => client.getMobBookMaps(id),
    enabled: Number.isFinite(id) && features.hasMaps,
  });
  // Optional — only a handful of mobs are summoned by an item.
  const summonedFromQ = useQuery({
    queryKey: ['db', 'mob', id, 'summoned-from'],
    queryFn: () => client.getMobSummonedFrom(id),
    enabled: Number.isFinite(id),
  });

  const dropSort = useListSort(dropsQ.data, [
    { id: 'name', label: 'Name', get: (d) => d.itemName },
    { id: 'id', label: 'Item ID', get: (d) => d.itemId },
  ]);
  const mapsSort = useListSort(mapsQ.data, [
    { id: 'name', label: 'Map name', get: (m) => m.name },
    { id: 'street', label: 'Street', get: (m) => m.streetName },
    { id: 'spawns', label: 'Spawns', get: (m) => m.spawnCount },
  ]);
  const questsSort = useListSort(questsQ.data, [
    { id: 'name', label: 'Quest name', get: (q) => q.name },
    { id: 'level', label: 'Required level', get: (q) => q.requiredLevel },
  ]);
  const summonedFromSort = useListSort(summonedFromQ.data, [
    { id: 'name', label: 'Item name', get: (s) => s.name },
    { id: 'count', label: 'Spawn count', get: (s) => s.spawnCount },
  ]);

  const paletteItems = useMemo<CommandItem[]>(
    () => [
      {
        id: 'copy-mob-id',
        group: 'context',
        label: 'Copy mob ID',
        keywords: ['copy', 'id', 'clipboard'],
        icon: Copy,
        onSelect: () => navigator.clipboard.writeText(String(id)),
      },
    ],
    [id],
  );
  useDetailPalette({ entity: 'mob', id, name: mobQ.data?.name, items: paletteItems });
  usePageTitle(mobQ.data?.name);

  if (mobQ.isLoading) return <DetailPageLoading entity="Mob" id={id} />;
  if (mobQ.error) {
    return <DetailPageError entity="Mob" error={mobQ.error} onRetry={() => void mobQ.refetch()} />;
  }
  if (!mobQ.data) return <DetailPageNotFound entity="Mob" id={id} />;

  const m = mobQ.data;
  const statTiles = (
    <>
      <StatTile label="Level" value={m.level ?? '—'} color="var(--stat-level)" />
      <StatTile
        label="HP"
        value={m.hp?.toLocaleString() ?? '—'}
        color="var(--stat-hp)"
        rollDelayMs={30}
      />
      <StatTile
        label="MP"
        value={m.mp?.toLocaleString() ?? '—'}
        color="var(--stat-mp)"
        rollDelayMs={60}
      />
      <StatTile
        label="EXP"
        value={<ExpValue exp={m.exp} rollDelayMs={90} />}
        color="var(--stat-exp)"
      />
    </>
  );
  return (
    <DetailPageLayout
      stats={statTiles}
      header={
        <DetailHeader
          entity="mob"
          id={m.id}
          title={m.name}
          badges={
            m.isBoss && (
              <Chip tone="gold" icon={Crown}>
                Boss
              </Chip>
            )
          }
        />
      }
      aside={
        <>
          {(showIds || m.isBoss) && (
            <InfoSection title="Info">
              {showIds && <InfoRow label="ID" value={String(m.id)} mono />}
              {m.isBoss && <InfoRow label="Boss" value="Yes" />}
            </InfoSection>
          )}
          {/* On mobile the same tiles sit in the strip under the header. */}
          <section className="max-md:hidden">
            <SectionHeader title="Stats" size="panel" className="mb-2" />
            <div className="grid grid-cols-2 gap-1.5">{statTiles}</div>
          </section>
          <MobElementsSection element={m.elementAttack} />
          <MobCalculatedSection mob={m} />
          <SourceSection path={m.sourcePath} />
        </>
      }
    >
      <CollectionBadgeStrip entityType="mob" entityId={m.id} />

      <DetailListSection
        icon={Package}
        title="Drops"
        count={dropsQ.data?.length}
        isLoading={dropsQ.isLoading}
        isEmpty={dropsQ.data?.length === 0}
        action={
          dropsQ.data && dropsQ.data.length > 0 ? (
            <ListSortControl
              fields={dropSort.fieldOptions}
              value={dropSort.sort}
              onChange={dropSort.setSort}
            />
          ) : null
        }
      >
        {dropSort.sorted.map((d) =>
          d.entity === null ? (
            <li
              key={d.itemId}
              className="flex min-h-[46px] items-center gap-3 px-3 py-[5px] text-[13.5px]"
            >
              <EntityAvatar entity="item" id={d.itemId} alt={d.itemName ?? undefined} />
              <span className="text-muted-foreground min-w-0 flex-1 truncate italic">
                {d.itemName ?? `Item #${d.itemId}`}
              </span>
              <span className="text-muted-foreground shrink-0 text-[11.5px]">
                <DropCategory itemId={d.itemId} />
              </span>
              {showIds && (
                <span className="text-muted-foreground shrink-0 font-mono text-xs">{d.itemId}</span>
              )}
            </li>
          ) : (
            <EntityRow
              key={d.itemId}
              entity={d.entity}
              id={d.itemId}
              name={d.itemName}
              meta={<DropCategory itemId={d.itemId} />}
            />
          ),
        )}
      </DetailListSection>

      {features.hasMaps && (
        <DetailListSection
          icon={MapIcon}
          title="Appears on"
          count={mapsQ.data?.length}
          isLoading={mapsQ.isLoading}
          isEmpty={mapsQ.data?.length === 0}
          loadingLabel="Loading maps…"
          action={
            mapsQ.data && mapsQ.data.length > 0 ? (
              <ListSortControl
                fields={mapsSort.fieldOptions}
                value={mapsSort.sort}
                onChange={mapsSort.setSort}
              />
            ) : null
          }
        >
          {mapsSort.sorted.map((mp) => (
            <EntityRow
              key={mp.id}
              entity="map"
              id={mp.id}
              name={mp.name}
              subtitle={mp.streetName}
              meta={mp.spawnCount !== null && mp.spawnCount > 0 ? `×${mp.spawnCount}` : undefined}
              trailing={
                mp.minimapPath && (
                  <Link
                    to={`/maps/${mp.id}?viewer=mob:${m.id}`}
                    aria-label={`Show ${m.name} on ${mp.name ?? `Map ${mp.id}`}`}
                    title="Show on map"
                    className="text-muted-foreground hover:bg-background hover:text-foreground focus-visible:ring-primary/60 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md opacity-0 transition focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 group-hover:opacity-100 max-md:opacity-100"
                  >
                    <MapPin className="h-4 w-4" />
                  </Link>
                )
              }
            />
          ))}
        </DetailListSection>
      )}

      {(bookMapsQ.data?.length ?? 0) > 0 && (
        <DetailListSection
          icon={BookOpen}
          title="Bestiary maps"
          count={bookMapsQ.data?.length}
          isLoading={false}
          isEmpty={false}
        >
          {bookMapsQ.data?.map((b) => (
            <EntityRow
              key={b.mapId}
              entity="map"
              id={b.mapId}
              name={b.name}
              subtitle={b.streetName}
            />
          ))}
        </DetailListSection>
      )}

      {(summonedFromQ.data?.length ?? 0) > 0 && (
        <DetailListSection
          icon={Wand2}
          title="Summoned from"
          count={summonedFromQ.data?.length}
          isLoading={false}
          isEmpty={false}
          action={
            summonedFromQ.data && summonedFromQ.data.length > 1 ? (
              <ListSortControl
                fields={summonedFromSort.fieldOptions}
                value={summonedFromSort.sort}
                onChange={summonedFromSort.setSort}
              />
            ) : null
          }
        >
          {summonedFromSort.sorted.map((s) => (
            <EntityRow
              key={s.itemId}
              entity="item"
              id={s.itemId}
              name={s.name}
              meta={s.spawnCount > 1 ? `×${s.spawnCount}` : undefined}
            />
          ))}
        </DetailListSection>
      )}

      {features.hasQuests && (
        <DetailListSection
          icon={ScrollText}
          title="Required by quests"
          count={questsQ.data?.length}
          isLoading={questsQ.isLoading}
          isEmpty={questsQ.data?.length === 0}
          loadingLabel="Loading quests…"
          action={
            questsQ.data && questsQ.data.length > 0 ? (
              <ListSortControl
                fields={questsSort.fieldOptions}
                value={questsSort.sort}
                onChange={questsSort.setSort}
              />
            ) : null
          }
        >
          {questsSort.sorted.map((q) => (
            <EntityRow
              key={q.id}
              entity="quest"
              id={q.id}
              name={q.name}
              subtitle={q.parent}
              meta={q.requiredLevel !== null ? `Lvl ${q.requiredLevel}+` : undefined}
            />
          ))}
        </DetailListSection>
      )}
    </DetailPageLayout>
  );
}

/** The inventory tab a drop lands in (Use, Etc, …), so a drop list scans by kind. */
function DropCategory({ itemId }: { itemId: number }) {
  const category = inventoryCategoryOf(itemId);
  return category ? <span className="capitalize">{category}</span> : null;
}
