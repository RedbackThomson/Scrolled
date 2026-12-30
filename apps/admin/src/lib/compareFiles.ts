import {
  CONTENT_TYPE_DEFS,
  type ContentRule,
  type Correction,
  type EntryChoice,
  type NamedSource,
  type RulesFile,
  type ShopItem,
} from '@scrolled/game-db/db/content';
import { correctionKey, correctionText } from '@/lib/corrections';
import { priceText } from '@/lib/price';
import { plural } from '@/lib/text';
import { cap } from '@/lib/fieldDisplay';

export interface CompareItem {
  key: string;
  label: string;
  mine: string;
  theirs: string;
  /** Both sides carry a note and they differ */
  noteConflict?: { mine: string; theirs: string };
  /** Take their version. Your own note stays unless `theirNote` is set. */
  apply: (file: RulesFile, theirNote?: boolean) => RulesFile;
}

export interface Comparison {
  /** Their "keep visible" choices you have no choice for; combined with yours in one step */
  exceptions: EntryChoice[];
  items: CompareItem[];
}

const choiceKey = (c: { type: string; id: number }) => `${c.type}:${c.id}`;
const ruleBody = ({ id: _id, name: _name, note: _note, seen: _seen, ...r }: ContentRule) =>
  JSON.stringify(r);
const corrBody = ({ id: _id, note: _note, ...c }: Correction) => JSON.stringify(c);

function withNote<T extends { note?: string }>(
  theirs: T,
  mine: T | undefined,
  theirNote?: boolean,
): T {
  const { note: _n, ...rest } = theirs;
  const note = theirNote ? theirs.note : (mine?.note ?? theirs.note);
  return (note ? { ...rest, note } : rest) as T;
}

function conflict(a?: string, b?: string) {
  return a && b && a !== b ? { mine: a, theirs: b } : undefined;
}

function ruleState(r: ContentRule | undefined): string {
  if (!r) return 'Not in your file';
  const many = CONTENT_TYPE_DEFS[r.type].many;
  const verb = r.action === 'keep' ? 'keep' : 'hide';
  return r.enabled ? `${cap(verb)}s ${many}` : `Off, would ${verb} ${many}`;
}

/** What another rules file would change in yours. Nothing is applied here. */
export function compareFiles(mine: RulesFile, theirs: RulesFile): Comparison {
  const myChoices = new Map(mine.choices.map((c) => [choiceKey(c), c]));
  const exceptions: EntryChoice[] = [];
  const items: CompareItem[] = [];

  for (const t of theirs.choices) {
    const m = myChoices.get(choiceKey(t));
    if (!m && t.decision === 'keep') {
      exceptions.push(t);
      continue;
    }
    if (m && m.decision === t.decision) continue;
    const def = CONTENT_TYPE_DEFS[t.type];
    items.push({
      key: `choice:${choiceKey(t)}`,
      label: `${def.label.replace(/s$/, '')} “${t.name}” (${t.id})`,
      mine: m ? (m.decision === 'hide' ? 'Hidden by you' : 'Kept by you') : 'No choice',
      theirs: t.decision === 'hide' ? 'Hidden' : 'Kept visible',
      noteConflict: conflict(m?.note, t.note),
      apply: (f, theirNote) => {
        const own = f.choices.find((c) => choiceKey(c) === choiceKey(t));
        return {
          ...f,
          choices: [
            ...f.choices.filter((c) => choiceKey(c) !== choiceKey(t)),
            withNote(t, own, theirNote),
          ],
        };
      },
    });
  }

  const myRules = new Map(mine.rules.map((r) => [r.id, r]));
  for (const t of theirs.rules) {
    const m = myRules.get(t.id);
    if (m && ruleBody(m) === ruleBody(t)) continue;
    items.push({
      key: `rule:${t.id}`,
      label: `Rule “${t.name}”`,
      mine: ruleState(m),
      theirs: ruleState(t),
      noteConflict: conflict(m?.note, t.note),
      apply: (f, theirNote) => {
        const own = f.rules.find((r) => r.id === t.id);
        const next = { ...withNote(t, own, theirNote), ...(own?.seen ? { seen: own.seen } : {}) };
        if (!next.seen) delete next.seen;
        return own
          ? { ...f, rules: f.rules.map((r) => (r.id === t.id ? next : r)) }
          : { ...f, rules: [...f.rules, next] };
      },
    });
  }

  const myCorr = new Map(mine.corrections.map((c) => [correctionKey(c), c]));
  for (const t of theirs.corrections) {
    const m = myCorr.get(correctionKey(t));
    if (m && corrBody(m) === corrBody(t)) continue;
    items.push({
      key: `corr:${correctionKey(t)}`,
      label: correctionText(t),
      mine: m ? correctionText(m) : 'Not in your file',
      theirs: correctionText(t),
      noteConflict: conflict(m?.note, t.note),
      apply: (f, theirNote) => {
        const own = f.corrections.find((c) => correctionKey(c) === correctionKey(t));
        const next = { ...withNote(t, own, theirNote), id: own?.id ?? t.id };
        return own
          ? { ...f, corrections: f.corrections.map((c) => (c === own ? next : c)) }
          : { ...f, corrections: [...f.corrections, next] };
      },
    });
  }
  const shopKey = (x: ShopItem) => `${x.npc.id}:${x.item.id}`;
  const myShops = new Map((mine.shops ?? []).map((x) => [shopKey(x), x]));
  for (const t of theirs.shops ?? []) {
    const m = myShops.get(shopKey(t));
    if (m && priceText(m.price) === priceText(t.price)) continue;
    items.push({
      key: `shop:${shopKey(t)}`,
      label: `${t.npc.name} sells ${t.item.name}`,
      mine: m ? priceText(m.price) : 'Not in your file',
      theirs: priceText(t.price),
      noteConflict: conflict(m?.note, t.note),
      apply: (f, theirNote) => {
        const own = (f.shops ?? []).find((x) => shopKey(x) === shopKey(t));
        const next = { ...withNote(t, own, theirNote), id: own?.id ?? t.id };
        const shops = f.shops ?? [];
        return { ...f, shops: own ? shops.map((x) => (x === own ? next : x)) : [...shops, next] };
      },
    });
  }

  // Sources match by name: two authors naming the same event mean the same place.
  const nameKey = (x: NamedSource) => x.name.trim().toLowerCase();
  const mySources = new Map((mine.sources ?? []).map((x) => [nameKey(x), x]));
  for (const t of theirs.sources ?? []) {
    const m = mySources.get(nameKey(t));
    const body = ({ id: _id, note: _note, ...x }: NamedSource) => JSON.stringify(x);
    if (m && body(m) === body(t)) continue;
    items.push({
      key: `source:${nameKey(t)}`,
      label: `Source “${t.name}”`,
      mine: m ? plural(m.items.length, 'item') : 'Not in your file',
      theirs: plural(t.items.length, 'item'),
      noteConflict: conflict(m?.note, t.note),
      apply: (f, theirNote) => {
        const own = (f.sources ?? []).find((x) => nameKey(x) === nameKey(t));
        const next = { ...withNote(t, own, theirNote), id: own?.id ?? t.id };
        const sources = f.sources ?? [];
        return {
          ...f,
          sources: own ? sources.map((x) => (x === own ? next : x)) : [...sources, next],
        };
      },
    });
  }
  return { exceptions, items };
}

export function combineExceptions(file: RulesFile, exceptions: EntryChoice[]): RulesFile {
  const have = new Set(file.choices.map(choiceKey));
  return {
    ...file,
    choices: [...file.choices, ...exceptions.filter((c) => !have.has(choiceKey(c)))],
  };
}
