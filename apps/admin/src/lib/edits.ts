import type {
  NamedSource,
  Price,
  ShopItem,
  ContentRule,
  ContentType,
  Correction,
  EntryChoice,
  LinkCorrection,
  RulesFile,
} from '@scrolled/game-db/db/content';
import { newId } from '@/lib/text';

/** Set, change or clear the author's choice for entries. Notes are kept. */
export function setChoices(
  file: RulesFile,
  type: ContentType,
  entries: { id: number; name: string }[],
  decision: 'hide' | 'keep' | null,
): RulesFile {
  const ids = new Set(entries.map((e) => e.id));
  const kept = file.choices.filter((c) => !(c.type === type && ids.has(c.id)));
  if (!decision) return { ...file, choices: kept };
  const old = new Map(file.choices.filter((c) => c.type === type).map((c) => [c.id, c]));
  const added: EntryChoice[] = entries.map((e) => ({
    type,
    id: e.id,
    name: e.name,
    decision,
    ...(old.get(e.id)?.note ? { note: old.get(e.id)!.note } : {}),
  }));
  return { ...file, choices: [...kept, ...added] };
}

export function choiceFor(file: RulesFile, type: ContentType, id: number): EntryChoice | undefined {
  return file.choices.find((c) => c.type === type && c.id === id);
}

export function updateRule(file: RulesFile, rule: ContentRule): RulesFile {
  const exists = file.rules.some((r) => r.id === rule.id);
  return {
    ...file,
    rules: exists ? file.rules.map((r) => (r.id === rule.id ? rule : r)) : [rule, ...file.rules],
  };
}

export function addLink(
  file: RulesFile,
  link: LinkCorrection['link'],
  from: { id: number; name: string },
  to: { id: number; name: string },
  note?: string,
  amount?: number,
): RulesFile {
  // Re-adding a link the author removed just undoes the removal.
  const removed = file.corrections.find(
    (c) =>
      c.kind === 'link' &&
      c.link === link &&
      c.op === 'remove' &&
      c.from.id === from.id &&
      c.to.id === to.id,
  );
  if (removed) return { ...file, corrections: file.corrections.filter((c) => c !== removed) };
  const c: Correction = {
    id: newId('c'),
    kind: 'link',
    link,
    op: 'add',
    from,
    to,
    ...(amount !== undefined ? { amount } : {}),
    ...(note ? { note } : {}),
  };
  return { ...file, corrections: [...file.corrections, c] };
}

/** Sets how many a link asks for, replacing an earlier amount the author set. */
export function setLinkAmount(
  file: RulesFile,
  link: LinkCorrection['link'],
  from: { id: number; name: string },
  to: { id: number; name: string },
  amount: number,
): RulesFile {
  const prev = file.corrections.find(
    (c): c is LinkCorrection =>
      c.kind === 'link' &&
      c.link === link &&
      c.op === 'add' &&
      c.from.id === from.id &&
      c.to.id === to.id,
  );
  const others = file.corrections.filter((c) => c !== prev);
  const c: Correction = {
    id: newId('c'),
    kind: 'link',
    link,
    op: 'add',
    from,
    to,
    amount,
    ...(prev?.note ? { note: prev.note } : {}),
  };
  return { ...file, corrections: [...others, c] };
}

export function removeLink(
  file: RulesFile,
  link: LinkCorrection['link'],
  from: { id: number; name: string },
  to: { id: number; name: string },
): RulesFile {
  const added = file.corrections.find(
    (c) =>
      c.kind === 'link' &&
      c.link === link &&
      c.op === 'add' &&
      c.from.id === from.id &&
      c.to.id === to.id,
  );
  if (added) return { ...file, corrections: file.corrections.filter((c) => c !== added) };
  const c: Correction = { id: newId('c'), kind: 'link', link, op: 'remove', from, to };
  return { ...file, corrections: [...file.corrections, c] };
}

export function setValue(
  file: RulesFile,
  type: ContentType,
  entity: { id: number; name: string },
  field: string,
  from: string | number | null,
  to: string | number | null,
  note?: string,
  /** Keep the correction even when it matches the game files, to overrule a shared rule. */
  force = false,
): RulesFile {
  const same = (c: Correction) =>
    c.kind === 'value' && c.type === type && c.entity.id === entity.id && c.field === field;
  const prev = file.corrections.find(same);
  // A second edit to the same value still records what the game files said.
  if (prev?.kind === 'value') from = prev.from;
  const others = file.corrections.filter((c) => !same(c));
  if (to === from && !force) return { ...file, corrections: others };
  const c: Correction = {
    id: newId('c'),
    kind: 'value',
    type,
    entity,
    field,
    from,
    to,
    ...(note ? { note } : {}),
  };
  return { ...file, corrections: [...others, c] };
}

export function removeCorrection(file: RulesFile, id: string): RulesFile {
  return { ...file, corrections: file.corrections.filter((c) => c.id !== id) };
}

export function setChoiceNote(
  file: RulesFile,
  type: ContentType,
  id: number,
  note: string,
): RulesFile {
  return {
    ...file,
    choices: file.choices.map((c) => {
      if (c.type !== type || c.id !== id) return c;
      const { note: _old, ...rest } = c;
      return note.trim() ? { ...rest, note } : rest;
    }),
  };
}

/** Use what the game files say now as the correction's starting point. */
export function acceptCurrent(
  file: RulesFile,
  id: string,
  current: string | number | null,
): RulesFile {
  return {
    ...file,
    corrections: file.corrections.map((c) =>
      c.id === id && c.kind === 'value' ? { ...c, from: current } : c,
    ),
  };
}

type Ref = { id: number; name: string };

/** Adds or updates the shop row for an NPC and item; one row per pair. */
export function setShop(
  file: RulesFile,
  npc: Ref,
  item: Ref,
  price: Price | undefined,
  note?: string,
): RulesFile {
  const shops = file.shops ?? [];
  const prev = shops.find((s) => s.npc.id === npc.id && s.item.id === item.id);
  const row: ShopItem = {
    id: prev?.id ?? newId('s'),
    npc,
    item,
    ...(price ? { price } : {}),
    ...((note ?? prev?.note) ? { note: note ?? prev?.note } : {}),
  };
  return {
    ...file,
    shops: prev ? shops.map((s) => (s === prev ? row : s)) : [...shops, row],
  };
}

export function removeShop(file: RulesFile, id: string): RulesFile {
  return { ...file, shops: (file.shops ?? []).filter((s) => s.id !== id) };
}

export function saveSource(file: RulesFile, source: NamedSource): RulesFile {
  const sources = file.sources ?? [];
  const exists = sources.some((s) => s.id === source.id);
  return {
    ...file,
    sources: exists ? sources.map((s) => (s.id === source.id ? source : s)) : [...sources, source],
  };
}

export function removeSource(file: RulesFile, id: string): RulesFile {
  return { ...file, sources: (file.sources ?? []).filter((s) => s.id !== id) };
}

/** Puts items in a source; items already in it keep their own chance. */
export function addSourceItems(
  file: RulesFile,
  sourceId: string,
  items: { item: Ref; chance?: number }[],
): RulesFile {
  const src = (file.sources ?? []).find((s) => s.id === sourceId);
  if (!src) return file;
  const have = new Set(src.items.map((i) => i.item.id));
  const added = items.filter((i) => !have.has(i.item.id));
  return saveSource(file, { ...src, items: [...src.items, ...added] });
}

export function removeSourceItem(file: RulesFile, sourceId: string, itemId: number): RulesFile {
  const src = (file.sources ?? []).find((s) => s.id === sourceId);
  if (!src) return file;
  return saveSource(file, { ...src, items: src.items.filter((i) => i.item.id !== itemId) });
}

export function newSource(name: string): NamedSource {
  return { id: newId('n'), name, items: [] };
}
