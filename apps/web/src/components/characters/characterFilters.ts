import { ABILITY_STAT_FIELDS } from '@scrolled/game-db/domain/abilityStats';
import { ANY_CLASS } from '@scrolled/game-db/domain/equipJobs';
import { equipClassOfJob, jobLineage } from '@scrolled/game-db/domain/jobs';
import type { ColumnFilter } from '@/db';
import type { CharacterRecord, CharacterStats } from '@/db/user';

/** List pages "For my character" can personalise. */
export type CharacterListScope = 'equip' | 'weapon' | 'mob' | 'quest' | 'skill';

/** Quests count as near a character from this many levels below up to their level. */
export const QUEST_LEVELS_BELOW = 9;
/** Mobs count as near a character within this many levels either way. */
export const MOB_LEVEL_SPREAD = 5;

export function questLevelWindow(level: number): { min: number; max: number } {
  return { min: Math.max(1, level - QUEST_LEVELS_BELOW), max: level };
}

export function mobLevelWindow(level: number): { min: number; max: number } {
  return { min: Math.max(1, level - MOB_LEVEL_SPREAD), max: level + MOB_LEVEL_SPREAD };
}

export interface CharacterFilterContext {
  /** Job ids the dataset defines; empty when it has no classes. */
  jobIds: ReadonlySet<number>;
  /** Weapon types the character's class uses, or null for no answer. */
  weaponTypes: readonly string[] | null;
}

const STAT_KEYS: Record<string, keyof CharacterStats> = {
  STR: 'str',
  DEX: 'dex',
  INT: 'int',
  LUK: 'luk',
};

/**
 * The ordinary column filters that describe what suits a character on one list
 * page. They're applied as normal, visible, removable filters, so nothing is
 * hidden that the player can't see and undo.
 */
export function characterListFilters(
  scope: CharacterListScope,
  c: CharacterRecord,
  ctx: CharacterFilterContext,
): Record<string, ColumnFilter> {
  const out: Record<string, ColumnFilter> = {};
  const knownJob = c.jobId != null && ctx.jobIds.has(c.jobId) ? c.jobId : null;
  const lineage = knownJob == null ? [] : jobLineage(knownJob).filter((j) => ctx.jobIds.has(j));

  if (scope === 'equip' || scope === 'weapon') {
    out.requiredLevel = { kind: 'range', max: c.level };
    if (knownJob != null) {
      out.requiredJob = { kind: 'enum', values: [equipClassOfJob(knownJob), ANY_CLASS] };
    }
    for (const f of ABILITY_STAT_FIELDS) {
      const have = c.stats[STAT_KEYS[f.label]!];
      if (have != null) out[f.required] = { kind: 'range', max: have };
    }
    out.cash = { kind: 'range', min: 0, max: 0 };
    if (scope === 'weapon' && knownJob != null && ctx.weaponTypes?.length) {
      out.equipType = { kind: 'enum', values: [...ctx.weaponTypes] };
    }
  } else if (scope === 'mob') {
    out.level = { kind: 'range', ...mobLevelWindow(c.level) };
  } else if (scope === 'quest') {
    out.requiredLevel = { kind: 'range', ...questLevelWindow(c.level) };
    if (lineage.length > 0) {
      out.requiredJobs = { kind: 'enum', values: [...lineage.map(String), ANY_CLASS] };
    }
  } else if (scope === 'skill') {
    if (lineage.length > 0) out.jobId = { kind: 'enum', values: lineage.map(String) };
  }
  return out;
}

/** Same filter, compared by value, so a re-ordered enum still counts as the character's. */
export function sameFilter(a: ColumnFilter | undefined, b: ColumnFilter): boolean {
  if (!a || a.kind !== b.kind) return false;
  if (a.kind === 'enum' && b.kind === 'enum') {
    return a.values.length === b.values.length && b.values.every((v) => a.values.includes(v));
  }
  if (a.kind === 'range' && b.kind === 'range') return a.min === b.min && a.max === b.max;
  return JSON.stringify(a) === JSON.stringify(b);
}
