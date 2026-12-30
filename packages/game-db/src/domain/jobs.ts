// Canonical job id → English name map for v83-era MapleStory.
//
// Most dumps we've seen carry these names in `String.wz/Job.img`; some
// versions (KMS-derived, certain private-server repacks) ship without
// `Job.img` entirely. The map here is used as a fallback by
// `extractors/extractJobs.ts` when the WZ tree is silent, so the skills
// listing still reads "Hero" instead of "Job 112" on those datasets.
//
// English-only by design: nothing in the project should ship a localised
// fallback for the same reason it doesn't ship game data — that belongs
// to the user's WZ files. When those exist, their names win.

import type { EquipClass } from './equipJobs';

/**
 * Job id → display name. Pure ASCII, English, no trademark references —
 * these are the in-game class names that have been the same since v83.
 */
export const JOB_NAMES_FALLBACK: Readonly<Record<number, string>> = {
  0: 'Beginner',

  100: 'Warrior',
  110: 'Fighter',
  111: 'Crusader',
  112: 'Hero',
  120: 'Page',
  121: 'White Knight',
  122: 'Paladin',
  130: 'Spearman',
  131: 'Dragon Knight',
  132: 'Dark Knight',

  200: 'Magician',
  210: 'F/P Wizard',
  211: 'F/P Mage',
  212: 'F/P Arch Mage',
  220: 'I/L Wizard',
  221: 'I/L Mage',
  222: 'I/L Arch Mage',
  230: 'Cleric',
  231: 'Priest',
  232: 'Bishop',

  300: 'Bowman',
  310: 'Hunter',
  311: 'Ranger',
  312: 'Bowmaster',
  320: 'Crossbowman',
  321: 'Sniper',
  322: 'Marksman',

  400: 'Thief',
  410: 'Assassin',
  411: 'Hermit',
  412: 'Night Lord',
  420: 'Bandit',
  421: 'Chief Bandit',
  422: 'Shadower',

  500: 'Pirate',
  510: 'Brawler',
  511: 'Marauder',
  512: 'Buccaneer',
  520: 'Gunslinger',
  521: 'Outlaw',
  522: 'Corsair',
};

/** Character level bands between job advancements. `max: null` is open-ended. */
export const JOB_LEVEL_BRACKETS: readonly { name: string; min: number; max: number | null }[] = [
  { name: 'Beginner', min: 0, max: 10 },
  { name: 'First Job', min: 10, max: 30 },
  { name: 'Second Job', min: 30, max: 70 },
  { name: 'Third Job', min: 70, max: 120 },
  { name: 'End Game', min: 120, max: null },
];

// Job ids in this game family encode advancement: the thousands digit is the
// class family (0 for the original classes), the hundreds digit the class, the
// tens digit the branch and the ones digit the advancement within it. So 412
// is Thief (400) → Assassin (410) → Hermit (411) → Night Lord (412). The jobs
// table stores no parent column, so every "earlier class" question goes
// through these helpers.

function familyBase(jobId: number): number {
  return Math.floor(jobId / 1000) * 1000;
}

/** The job's class before any branch: 412 → 400, 2112 → 2100, 0 → 0. */
export function firstJobOf(jobId: number): number {
  return Math.floor(jobId / 100) * 100;
}

/** The job's branch at its first advancement: 412 → 410; a first job is its own branch. */
export function branchOf(jobId: number): number {
  return Math.floor(jobId / 10) * 10;
}

/** True for a beginner or a first job, which hasn't chosen a branch yet. */
export function isUnbranched(jobId: number): boolean {
  return jobId % 100 === 0;
}

/**
 * The job and every job a character held on the way to it, beginner first:
 * 412 → [0, 400, 410, 411, 412]. Ids the dataset doesn't define are still
 * returned; callers that need real jobs intersect with the jobs table.
 */
export function jobLineage(jobId: number): number[] {
  const out = new Set<number>([familyBase(jobId)]);
  const first = firstJobOf(jobId);
  if (first !== familyBase(jobId)) out.add(first);
  if (!isUnbranched(jobId)) {
    for (let id = branchOf(jobId); id <= jobId; id++) out.add(id);
  }
  out.add(jobId);
  return [...out];
}

/** True when both jobs are advancements of one branch, e.g. 410 and 412. */
export function isSameBranch(a: number, b: number): boolean {
  return !isUnbranched(a) && !isUnbranched(b) && branchOf(a) === branchOf(b);
}

/**
 * The equip class a job wears gear for. The hundreds digit picks the class in
 * every family (1 Warrior … 5 Pirate); 0 is a beginner of any family.
 */
export function equipClassOfJob(jobId: number): EquipClass {
  return EQUIP_CLASS_BY_DIGIT[Math.floor((jobId % 1000) / 100)] ?? 'Beginner';
}

const EQUIP_CLASS_BY_DIGIT: Readonly<Record<number, EquipClass>> = {
  0: 'Beginner',
  1: 'Warrior',
  2: 'Magician',
  3: 'Bowman',
  4: 'Thief',
  5: 'Pirate',
};

/**
 * Weapon types a branch fights with, for branches whose skills name no
 * weapon. The game files carry this only in the wording of their mastery
 * skills, so it lives here rather than being read from English names. Any
 * weapon a branch's skills do name takes precedence over this table.
 */
export const BRANCH_WEAPON_TYPES_FALLBACK: Readonly<Record<number, readonly string[]>> = {
  110: ['one-handed-sword', 'two-handed-sword', 'one-handed-axe', 'two-handed-axe'],
  120: ['one-handed-sword', 'two-handed-sword', 'one-handed-mace', 'two-handed-mace'],
  130: ['spear', 'polearm'],
};

/** The job brackets as level ranges a range filter offers as shortcuts. */
export const JOB_LEVEL_QUICK_RANGES: readonly { label: string; value: [number, number] }[] =
  JOB_LEVEL_BRACKETS.map((b) => ({
    label: b.max == null ? `${b.name} (${b.min}+)` : `${b.name} (${b.min}–${b.max})`,
    value: [b.min, b.max ?? Infinity],
  }));
