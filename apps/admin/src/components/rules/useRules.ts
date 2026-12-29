import { useMemo } from 'react';
import { exampleRules, type ContentRule } from '@scrolled/game-db/db/content';
import { useDraft } from '@/stores/draft';

/** The file's own rules, then the examples it doesn't hold yet (always off). */
export function useRules(): { mine: ContentRule[]; starters: ContentRule[]; all: ContentRule[] } {
  const rules = useDraft((s) => s.file.rules);
  return useMemo(() => {
    const have = new Set(rules.map((r) => r.id));
    const starters = exampleRules().filter((r) => !have.has(r.id));
    return { mine: rules, starters, all: [...rules, ...starters] };
  }, [rules]);
}

export function unseenCount(rule: ContentRule, ids: number[]): number | null {
  if (!rule.seen) return null;
  const seen = new Set(rule.seen);
  return ids.filter((id) => !seen.has(id)).length;
}
