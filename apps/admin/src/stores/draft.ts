import { create } from 'zustand';
import { get as idbGet, set as idbSet } from 'idb-keyval';
import { emptyRulesFile, type RulesFile } from '@scrolled/game-db/db/content';

const STORE_KEY = 'scrolled-admin:draft';
const HISTORY = 100;

interface Persisted {
  file: RulesFile;
  saved: RulesFile;
}

interface DraftState extends Persisted {
  past: RulesFile[];
  future: RulesFile[];
  /** Bumps on every change, so queries that depend on the draft refetch. */
  version: number;
  hydrated: boolean;
  lastCoalesce: { key: string; at: number } | null;
  change: (fn: (f: RulesFile) => RulesFile, coalesce?: string) => void;
  undo: () => void;
  redo: () => void;
  /** Mark the draft as saved: the summary compares against this from now on. */
  markSaved: () => void;
  discard: () => void;
  /** Replace both draft and saved, e.g. after opening a file or starting fresh. */
  load: (file: RulesFile) => void;
  hydrate: () => Promise<void>;
}

let persistTimer: ReturnType<typeof setTimeout> | null = null;
function persist(state: Persisted) {
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => void idbSet(STORE_KEY, state), 300);
}

export const useDraft = create<DraftState>((set, get) => ({
  file: emptyRulesFile(),
  saved: emptyRulesFile(),
  past: [],
  future: [],
  version: 0,
  hydrated: false,
  lastCoalesce: null,

  change(fn, coalesce) {
    const { file, past, lastCoalesce, version, saved } = get();
    const next = fn(file);
    if (next === file) return;
    const now = Date.now();
    // Typing into one field makes one undo step, not one per key.
    const merge = coalesce && lastCoalesce?.key === coalesce && now - lastCoalesce.at < 1500;
    set({
      file: next,
      past: merge ? past : [...past, file].slice(-HISTORY),
      future: [],
      version: version + 1,
      lastCoalesce: coalesce ? { key: coalesce, at: now } : null,
    });
    persist({ file: next, saved });
  },

  undo() {
    const { past, file, future, version, saved } = get();
    const prev = past[past.length - 1];
    if (!prev) return;
    set({
      file: prev,
      past: past.slice(0, -1),
      future: [file, ...future],
      version: version + 1,
      lastCoalesce: null,
    });
    persist({ file: prev, saved });
  },

  redo() {
    const { past, file, future, version, saved } = get();
    const next = future[0];
    if (!next) return;
    set({
      file: next,
      past: [...past, file],
      future: future.slice(1),
      version: version + 1,
      lastCoalesce: null,
    });
    persist({ file: next, saved });
  },

  markSaved() {
    const { file } = get();
    set({ saved: file });
    persist({ file, saved: file });
  },

  discard() {
    const { saved } = get();
    get().change(() => saved);
  },

  load(file) {
    const { file: current, past, version } = get();
    set({
      file,
      saved: file,
      past: [...past, current].slice(-HISTORY),
      future: [],
      version: version + 1,
    });
    persist({ file, saved: file });
  },

  async hydrate() {
    const stored = await idbGet<Persisted>(STORE_KEY);
    if (stored?.file && stored.saved) {
      set({ file: stored.file, saved: stored.saved, version: get().version + 1 });
    }
    set({ hydrated: true });
  },
}));

/** Number of differences between the draft and the last save, for the Save badge. */
export function changeCount(saved: RulesFile, file: RulesFile): number {
  let n = 0;
  const key = (c: { type: string; id: number }) => `${c.type}:${c.id}`;
  const a = new Map(saved.choices.map((c) => [key(c), JSON.stringify(c)]));
  const b = new Map(file.choices.map((c) => [key(c), JSON.stringify(c)]));
  for (const k of new Set([...a.keys(), ...b.keys()])) if (a.get(k) !== b.get(k)) n++;
  const strip = ({ seen: _seen, ...r }: RulesFile['rules'][number]) => JSON.stringify(r);
  const ra = new Map(saved.rules.map((r) => [r.id, strip(r)]));
  const rb = new Map(file.rules.map((r) => [r.id, strip(r)]));
  for (const k of new Set([...ra.keys(), ...rb.keys()])) if (ra.get(k) !== rb.get(k)) n++;
  const ca = new Map(saved.corrections.map((c) => [c.id, JSON.stringify(c)]));
  const cb = new Map(file.corrections.map((c) => [c.id, JSON.stringify(c)]));
  for (const k of new Set([...ca.keys(), ...cb.keys()])) if (ca.get(k) !== cb.get(k)) n++;
  for (const list of ['shops', 'sources'] as const) {
    const la = new Map((saved[list] ?? []).map((x) => [x.id, JSON.stringify(x)]));
    const lb = new Map((file[list] ?? []).map((x) => [x.id, JSON.stringify(x)]));
    for (const k of new Set([...la.keys(), ...lb.keys()])) if (la.get(k) !== lb.get(k)) n++;
  }
  if (saved.name !== file.name || saved.owner !== file.owner || saved.notes !== file.notes) n++;
  return n;
}
