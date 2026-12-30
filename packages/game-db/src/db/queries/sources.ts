import type { Sqlite } from '../sqlite';

/** What a shop asks for, as the site shows it. */
export interface ShopPrice {
  mesos: number | null;
  /** Set when the shop asks for an item instead of mesos. */
  item: { id: number; name: string } | null;
  amount: number | null;
}

export interface ItemSeller {
  npcId: number;
  name: string;
  price: ShopPrice;
  note: string | null;
}

export interface ItemNamedSource {
  sourceId: string;
  name: string;
  npc: { id: number; name: string } | null;
  map: { id: number; name: string } | null;
  /** Percent, from the item's own entry or else the source. */
  chance: number | null;
  note: string | null;
}

export interface ShopOffer {
  itemId: number;
  name: string;
  /** Items and equips share ids, so links need to know which page to open. */
  entity: 'item' | 'equip';
  price: ShopPrice;
  note: string | null;
}

type PriceRow = {
  price_mesos: number | null;
  price_item_id: number | null;
  price_item_name: string | null;
  price_amount: number | null;
};

const PRICE_ITEM = `COALESCE(
  (SELECT i.name FROM items i WHERE i.id = s.price_item_id),
  (SELECT e.name FROM equips e WHERE e.id = s.price_item_id)) AS price_item_name`;

function priceOf(r: PriceRow): ShopPrice {
  return {
    mesos: r.price_mesos,
    item: r.price_item_id != null ? { id: r.price_item_id, name: r.price_item_name ?? '' } : null,
    amount: r.price_amount,
  };
}

/** NPCs a rules file says sell the item. Hidden NPCs drop out through the npcs view. */
export function getItemSoldBy(sql: Sqlite, itemId: number): ItemSeller[] {
  return sql
    .selectObjects<PriceRow & { npc_id: number; name: string; note: string | null }>(
      `SELECT s.npc_id, n.name, s.price_mesos, s.price_item_id, s.price_amount, s.note, ${PRICE_ITEM}
       FROM content_shop_items s JOIN npcs n ON n.id = s.npc_id
       WHERE s.item_id = ? ORDER BY COALESCE(s.price_mesos, 0), n.name`,
      [itemId],
    )
    .map((r) => ({ npcId: r.npc_id, name: r.name, price: priceOf(r), note: r.note }));
}

/** Sources a rules file names for the item. */
export function getItemNamedSources(sql: Sqlite, itemId: number): ItemNamedSource[] {
  return sql
    .selectObjects<{
      id: string;
      name: string;
      npc_id: number | null;
      npc_name: string | null;
      map_id: number | null;
      map_name: string | null;
      chance: number | null;
      note: string | null;
    }>(
      `SELECT c.id, c.name, c.npc_id, n.name AS npc_name, c.map_id,
              COALESCE(NULLIF(m.name, ''), 'Unnamed map ' || m.id) AS map_name,
              COALESCE(si.chance, c.chance) AS chance, c.note
       FROM content_source_items si JOIN content_sources c ON c.id = si.source_id
       LEFT JOIN npcs n ON n.id = c.npc_id LEFT JOIN maps m ON m.id = c.map_id
       WHERE si.item_id = ? ORDER BY c.name`,
      [itemId],
    )
    .map((r) => ({
      sourceId: r.id,
      name: r.name,
      npc: r.npc_id != null && r.npc_name != null ? { id: r.npc_id, name: r.npc_name } : null,
      map: r.map_id != null && r.map_name != null ? { id: r.map_id, name: r.map_name } : null,
      chance: r.chance,
      note: r.note,
    }));
}

/** What an NPC sells according to the rules file, cheapest first. */
export function getNpcShop(sql: Sqlite, npcId: number): ShopOffer[] {
  return sql
    .selectObjects<
      PriceRow & {
        item_id: number;
        item_name: string | null;
        equip_name: string | null;
        note: string | null;
      }
    >(
      `SELECT s.item_id, i.name AS item_name, e.name AS equip_name, s.price_mesos,
              s.price_item_id, s.price_amount, s.note, ${PRICE_ITEM}
       FROM content_shop_items s LEFT JOIN items i ON i.id = s.item_id
       LEFT JOIN equips e ON e.id = s.item_id
       WHERE s.npc_id = ? AND (i.id IS NOT NULL OR e.id IS NOT NULL)
       ORDER BY COALESCE(s.price_mesos, 0), COALESCE(i.name, e.name)`,
      [npcId],
    )
    .map((r) => ({
      itemId: r.item_id,
      name: r.item_name ?? r.equip_name ?? '',
      entity: r.item_name != null ? 'item' : 'equip',
      price: priceOf(r),
      note: r.note,
    }));
}
