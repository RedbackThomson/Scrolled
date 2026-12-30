import { CONTENT_TYPE_DEFS, findEditField, type Correction } from '@scrolled/game-db/db/content';
import { cap, showValue } from '@/lib/fieldDisplay';

const LINK_VERB = {
  mobDrop: 'drops',
  mobMap: 'appears on',
  npcMap: 'appears on',
  questReward: 'gives',
  questItem: 'asks for',
  questMob: 'asks you to defeat',
  questPre: 'needs',
} as const;

function fmt(v: string | number | null): string {
  if (v == null || v === '') return '—';
  return typeof v === 'number' ? v.toLocaleString() : String(v);
}

export function correctionText(c: Correction): string {
  if (c.kind === 'value') {
    const f = findEditField(c.type, c.field);
    const show = (v: string | number | null) => (f ? showValue(f, v) : fmt(v));
    return `${c.entity.name || `${CONTENT_TYPE_DEFS[c.type].one} ${c.entity.id}`}: ${f ? cap(f.label) : c.field} ${show(c.from)} → ${show(c.to)}`;
  }
  const count = c.amount !== undefined ? ` (${c.amount.toLocaleString()})` : '';
  return c.op === 'add'
    ? `Added: ${c.from.name} ${LINK_VERB[c.link]} ${c.to.name}${count}`
    : `Removed: ${c.from.name} ${LINK_VERB[c.link]} ${c.to.name}`;
}

/** Identity of what a correction changes, ignoring its id and note. */
export function correctionKey(c: Correction): string {
  return c.kind === 'value'
    ? `v:${c.type}:${c.entity.id}:${c.field}`
    : `l:${c.link}:${c.from.id}:${c.to.id}`;
}

export function formatValue(v: string | number | null): string {
  return fmt(v);
}
