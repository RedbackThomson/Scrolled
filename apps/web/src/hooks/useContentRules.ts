// Keeps the game database in step with the visitor's rules file, and exposes
// the controls Settings needs. A managed build bakes its rules into the
// dataset, so there the visitor gets neither a file picker nor a switch.
import { useCallback, useEffect, useMemo } from 'react';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import {
  parseRulesFile,
  serializeRulesFile,
  type ApplyReport,
  type RulesFile,
} from '@scrolled/game-db/db/content';
import { getDbClient } from '@/db';
import { appConfig } from '@/config';
import { invalidateSearchIndex } from '@/search';
import {
  loadShowHidden,
  loadStoredRulesFile,
  storeRulesFile,
  storeShowHidden,
} from '@/lib/contentRulesStore';

const STATE_KEY = ['content-rules', 'state'] as const;
export const visitorRulesEnabled = appConfig.features.enableUserImport;

function normalize(json: string): string {
  return serializeRulesFile(parseRulesFile(json));
}

/** The queries the app shell waits on before it shows any page. */
const GATE_KEYS = [
  ['db', 'status'],
  ['db', 'loaded-files'],
];
const isGate = (key: readonly unknown[]) =>
  GATE_KEYS.some((g) => g.length === key.length && g.every((part, i) => part === key[i]));

/**
 * Refetching the shell's gate queries shows the boot screen and remounts every
 * page, which would drop Settings' load result. Their data is swapped in quietly
 * instead; nothing a rules file changes decides whether the shell can show.
 */
async function refreshEverything(qc: QueryClient) {
  invalidateSearchIndex();
  const db = getDbClient();
  await Promise.all([
    qc.invalidateQueries({ predicate: (q) => !isGate(q.queryKey) }),
    db.status().then((s) => qc.setQueryData(['db', 'status'], s)),
  ]);
}

/**
 * Re-apply the visitor's stored rules file when the game database no longer
 * holds it — after a dataset install replaced the database, for instance.
 * A dataset that arrived with its own rules keeps them until the visitor loads
 * a file of their own.
 */
export async function syncContentRules(qc: QueryClient): Promise<ApplyReport | null> {
  const db = getDbClient();
  if (!visitorRulesEnabled) {
    await db.setShowHiddenContent(false);
    return null;
  }
  // The database starts each session hiding entries, and lists may already
  // have loaded that way, so a visitor who shows hidden content needs a refresh.
  const showHidden = await loadShowHidden();
  await db.setShowHiddenContent(showHidden);
  const stored = await loadStoredRulesFile();
  let wanted: string | null = null;
  if (stored !== null) {
    try {
      wanted = normalize(stored);
    } catch {
      wanted = null;
    }
  }
  if (wanted === null || (await db.getContentRulesJson()) === wanted) {
    if (showHidden) await refreshEverything(qc);
    return null;
  }
  const report = await db.applyContentRules(wanted);
  await refreshEverything(qc);
  return report;
}

export function useContentRulesSync(): void {
  const qc = useQueryClient();
  const db = useMemo(() => getDbClient(), []);
  const statusQ = useQuery({ queryKey: ['db', 'status'], queryFn: () => db.status() });
  const stamp = statusQ.data ? `${statusQ.data.dataRevision}:${statusQ.data.schemaVersion}` : null;
  useEffect(() => {
    if (stamp === null) return;
    void syncContentRules(qc);
  }, [stamp, qc]);
}

export interface ContentRulesState {
  file: RulesFile | null;
  showHidden: boolean;
}

export function useContentRulesSettings() {
  const qc = useQueryClient();
  const db = useMemo(() => getDbClient(), []);
  const state = useQuery<ContentRulesState>({
    queryKey: STATE_KEY,
    queryFn: async () => {
      const stored = await loadStoredRulesFile();
      let file: RulesFile | null = null;
      if (stored) {
        try {
          file = parseRulesFile(stored);
        } catch {
          file = null;
        }
      }
      return { file, showHidden: await loadShowHidden() };
    },
    staleTime: Infinity,
  });

  const load = useMutation({
    mutationFn: async (text: string) => {
      const json = normalize(text);
      const report = await db.applyContentRules(json);
      await storeRulesFile(json);
      return report;
    },
    onSuccess: () => refreshEverything(qc),
  });

  const remove = useMutation({
    mutationFn: async () => {
      await storeRulesFile(null);
      return db.applyContentRules(null);
    },
    onSuccess: () => refreshEverything(qc),
  });

  const setShowHidden = useCallback(
    async (show: boolean) => {
      await storeShowHidden(show);
      await db.setShowHiddenContent(show);
      await refreshEverything(qc);
    },
    [db, qc],
  );

  return { state, load, remove, setShowHidden };
}
