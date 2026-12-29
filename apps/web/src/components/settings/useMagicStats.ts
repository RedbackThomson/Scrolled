import { useActiveCharacter } from '@/hooks/useCharacters';
import { useUserSetting } from '@/hooks/useUserSetting';
import {
  DEFAULT_MAGIC_STATS,
  MAGIC_STATS_KEY,
  magicStatsSchema,
  type MagicStats,
} from './magicStats';

export interface UseMagicStatsResult {
  /** The stored loadout with the active character's level and INT laid over it. */
  value: MagicStats;
  /** The loadout as stored, which is what the settings form edits. */
  stored: MagicStats;
  set: (next: MagicStats) => Promise<void>;
  reset: () => Promise<void>;
  loading: boolean;
  /** True once there's enough to compute — a spell and a non-zero INT. */
  configured: boolean;
  /** Set when the active character supplies the level, and INT if they have it. */
  fromCharacter: { name: string; level: boolean; int: boolean } | null;
}

export function useMagicStats(): UseMagicStatsResult {
  const pref = useUserSetting(MAGIC_STATS_KEY, magicStatsSchema, DEFAULT_MAGIC_STATS);
  const { character } = useActiveCharacter();
  const stored = pref.value;
  const characterInt = character?.stats.int ?? null;
  const value: MagicStats = character
    ? {
        ...stored,
        characterLevel: character.level,
        totalInt: characterInt ?? stored.totalInt,
      }
    : stored;
  return {
    value,
    stored,
    set: pref.set,
    reset: pref.reset,
    loading: pref.query.isPending,
    configured: value.skillId !== null && value.totalInt > 0,
    fromCharacter: character
      ? { name: character.name, level: true, int: characterInt !== null }
      : null,
  };
}
