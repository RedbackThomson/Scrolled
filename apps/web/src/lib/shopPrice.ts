import type { ShopPrice } from '@scrolled/game-db/db/queries/sources';

/** A shop price as it reads in a list: mesos, or a count of another item. */
export function shopPriceLabel(price: ShopPrice): string | undefined {
  if (price.item) return `${(price.amount ?? 1).toLocaleString()} ${price.item.name}`;
  if (price.mesos != null) return `${price.mesos.toLocaleString()} mesos`;
  return undefined;
}

/** Orders mesos prices first, cheapest first; item prices follow. */
export function shopPriceSort(price: ShopPrice): number | null {
  return price.item ? null : price.mesos;
}
