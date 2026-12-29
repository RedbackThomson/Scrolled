import { CONTENT_TYPE_DEFS, findField, type Correction } from '@scrolled/game-db/db/content';

const LINK_VERB = { mobDrop: 'drops', mobMap: 'appears on', npcMap: 'appears on' } as const;

function fmt(v: string | number | null): string {
  if (v == null || v === '') return '—';
  return typeof v === 'number' ? v.toLocaleString() : String(v);
}

export function correctionText(c: Correction): string {
  if (c.kind === 'value') {
    const label = findField(c.type, c.field)?.label ?? c.field;
    return `${c.entity.name || `${CONTENT_TYPE_DEFS[c.type].one} ${c.entity.id}`}: ${label} ${fmt(c.from)} → ${fmt(c.to)}`;
  }
  return `${c.from.name} ${LINK_VERB[c.link]} ${c.to.name} · ${c.op === 'add' ? 'added' : 'removed'}`;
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
