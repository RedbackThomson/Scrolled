import type { Price } from '@scrolled/game-db/db/content';

/** A shop price as text, or "No price" when the author hasn't set one. */
export function priceText(price: Price | undefined): string {
  if (!price) return 'No price';
  if ('mesos' in price) return `${price.mesos.toLocaleString()} mesos`;
  return `${price.amount.toLocaleString()} ${price.item.name}`;
}
