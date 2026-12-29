// Server Profile & Rules Engine — core types.
//
// A server profile is a declarative bundle of gameplay rule overrides. It
// carries no executable code: rates are plain numbers and systems reference
// calculators by id, so importing a profile can never run arbitrary logic.

/**
 * A signal that identifies a server from its game files. A fingerprint matches
 * when the string value at `<file>/<path>` contains `contains` (case-
 * insensitive). Profiles carry their own fingerprints so detection is
 * declarative data, not code.
 */
export interface ServerFingerprint {
  /** Logical WZ file name, e.g. "String.wz". */
  file: string;
  /** Property path within the file, e.g. "EULA.img/EULA/Text00". */
  path: string;
  /** Substring to look for in the property's string value (case-insensitive). */
  contains: string;
}

/**
 * Server emulators disagree on `info/mobRate`: some ignore it, some multiply
 * the respawn budget by it, and some cap the map at fewer mobs as it rises.
 * See docs/grind_score.md for the sources.
 */
export const SPAWN_RATE_RULES = ['ignore', 'linear', 'inverse-cap'] as const;
export type SpawnRateRule = (typeof SPAWN_RATE_RULES)[number];

export interface ServerProfile {
  id: string;
  name: string;
  description?: string;
  /**
   * Optional version stamp for tracking a profile as the server it models
   * changes over time. By convention an ISO date (`YYYY-MM-DD`) marking when
   * the profile's values were last confirmed accurate.
   */
  version?: string;
  /** Multipliers applied to canonical game values. */
  rates: {
    /** Multiplier applied to displayed EXP values. Defaults to 1 when absent. */
    exp?: number;
  };
  /** Pluggable rule systems, each referencing a registered calculator by id. */
  systems: {
    /** Id of the equip-stat-range calculator this profile uses. */
    equipStatCalculation?: string;
    /** How the server turns a map's `info/mobRate` into live mob counts. Defaults to `ignore`. */
    spawnRate?: SpawnRateRule;
    /**
     * How many levels above the player a mob may be and still give EXP.
     * Absent means the server sets no such limit.
     */
    expLevelsAbove?: number;
  };
  /** Optional signals used to auto-detect this profile from loaded game files. */
  fingerprints?: ServerFingerprint[];
}

/**
 * Stats an equip carries that roll a variance range when dropped, as base
 * values from the WZ data. Requirement stats (level, STR req, …), upgrade
 * slots, and fixed bonuses like speed/jump are excluded.
 */
export interface EquipBaseStats {
  attack: number | null;
  magicAttack: number | null;
  defense: number | null;
  magicDefense: number | null;
  accuracy: number | null;
  avoidability: number | null;
  incStr: number | null;
  incDex: number | null;
  incInt: number | null;
  incLuk: number | null;
  incHp: number | null;
  incMp: number | null;
}

export type EquipStatKey = keyof EquipBaseStats;

export const EQUIP_STAT_KEYS: readonly EquipStatKey[] = [
  'attack',
  'magicAttack',
  'defense',
  'magicDefense',
  'accuracy',
  'avoidability',
  'incStr',
  'incDex',
  'incInt',
  'incLuk',
  'incHp',
  'incMp',
];

/** A computed possible-roll range for one equip stat. */
export interface EquipStatRange {
  base: number;
  min: number;
  max: number;
  /**
   * Upper bound reachable only via a server's "godly" roll system, when the
   * profile's calculator models one. Omitted when there's no godly tier.
   */
  godlyMax?: number;
}

/**
 * A registered, trusted calculator. Implementations are native code shipped
 * with the app (or a fork) — never loaded from profile data.
 */
export interface EquipStatCalculator {
  id: string;
  /**
   * Possible dropped range for a single stat's base value. Returns null when
   * no meaningful range applies (e.g. a base of 0).
   */
  range(stat: EquipStatKey, base: number): EquipStatRange | null;
}
