import type { CharacterRecord } from '@/db/user';
import { useClassName } from './useCharacterClass';

/** "Night Lord · Level 110", or just the level when there's no class to name. */
export function useCharacterSummary(): (c: CharacterRecord, compact?: boolean) => string {
  const className = useClassName();
  return (c, compact) => {
    const level = compact ? `Lvl ${c.level}` : `Level ${c.level}`;
    const cls = className(c.jobId);
    return cls ? `${cls} · ${level}` : level;
  };
}
