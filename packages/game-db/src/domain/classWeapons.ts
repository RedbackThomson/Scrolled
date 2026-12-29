import { EQUIP_REQ_JOB_BIT } from './equipJobs';
import { EQUIP_TYPE_LOOKUP } from './equipTypes';
import {
  BRANCH_WEAPON_TYPES_FALLBACK,
  branchOf,
  equipClassOfJob,
  firstJobOf,
  isUnbranched,
} from './jobs';

/** What the dataset says about weapons, gathered once per question. */
export interface ClassWeaponFacts {
  /** A skill's job and the weapon code it requires (the weapon id's group, e.g. 47). */
  skillWeapons: readonly { jobId: number; code: number }[];
  /** Each non-cash weapon type with every `required_job` value its weapons carry. */
  weaponJobs: readonly { equipType: string; requiredJob: number | null }[];
}

const ONE_TWO_HANDED: Readonly<Record<string, string>> = {
  'one-handed-sword': 'two-handed-sword',
  'two-handed-sword': 'one-handed-sword',
  'one-handed-axe': 'two-handed-axe',
  'two-handed-axe': 'one-handed-axe',
  'one-handed-mace': 'two-handed-mace',
  'two-handed-mace': 'one-handed-mace',
};

/** A skill that needs a one-handed sword works with a two-handed one too. */
function withPairs(types: Iterable<string>): Set<string> {
  const out = new Set<string>();
  for (const t of types) {
    out.add(t);
    const pair = ONE_TWO_HANDED[t];
    if (pair) out.add(pair);
  }
  return out;
}

function typesFromSkills(facts: ClassWeaponFacts, match: (jobId: number) => boolean): Set<string> {
  const out: string[] = [];
  for (const s of facts.skillWeapons) {
    if (!match(s.jobId)) continue;
    const type = EQUIP_TYPE_LOOKUP[100 + s.code];
    if (type && type !== 'cash-weapon') out.push(type);
  }
  return withPairs(out);
}

/** A branch's own answer: its skills first, then the fallback table. */
function branchTypes(facts: ClassWeaponFacts, branch: number): Set<string> {
  const fromSkills = typesFromSkills(facts, (j) => !isUnbranched(j) && branchOf(j) === branch);
  if (fromSkills.size > 0) return fromSkills;
  return new Set(BRANCH_WEAPON_TYPES_FALLBACK[branch] ?? []);
}

/** Weapon types whose class-locked weapons are locked to this one class alone. */
function exclusiveTypes(facts: ClassWeaponFacts, bit: number): Set<string> {
  const verdict = new Map<string, boolean>();
  for (const w of facts.weaponJobs) {
    const job = w.requiredJob ?? 0;
    if (job === 0 || job === -1) continue;
    verdict.set(w.equipType, (verdict.get(w.equipType) ?? true) && job === bit);
  }
  return new Set([...verdict].filter(([, only]) => only).map(([type]) => type));
}

/**
 * The weapon types a job fights with, not every type it may equip — claws for
 * a Night Lord rather than everything a Thief can hold. Null when the job
 * hasn't picked a branch yet or nothing in the data or the fallback table
 * answers, in which case callers shouldn't narrow by weapon type at all.
 *
 * The answer comes from, in order: skills of the job's branch that name a
 * weapon; the fallback table; weapon types only this class may use, minus the
 * ones sibling branches claim; skills of the first job.
 */
export function weaponTypesForJob(jobId: number, facts: ClassWeaponFacts): string[] | null {
  if (isUnbranched(jobId)) return null;
  const branch = branchOf(jobId);

  const own = branchTypes(facts, branch);
  if (own.size > 0) return [...own];

  const equipClass = equipClassOfJob(jobId);
  const bit = equipClass === 'Beginner' ? undefined : EQUIP_REQ_JOB_BIT[equipClass];
  if (bit !== undefined) {
    const claimedBySiblings = new Set<string>();
    const first = firstJobOf(jobId);
    const siblings = new Set(
      facts.skillWeapons
        .map((s) => s.jobId)
        .filter((j) => !isUnbranched(j) && firstJobOf(j) === first && branchOf(j) !== branch)
        .map(branchOf),
    );
    for (const b of Object.keys(BRANCH_WEAPON_TYPES_FALLBACK).map(Number)) {
      if (firstJobOf(b) === first && b !== branch) siblings.add(b);
    }
    for (const b of siblings) for (const t of branchTypes(facts, b)) claimedBySiblings.add(t);
    const exclusive = [...exclusiveTypes(facts, bit)].filter((t) => !claimedBySiblings.has(t));
    if (exclusive.length > 0) return [...withPairs(exclusive)];
  }

  const fromFirstJob = typesFromSkills(facts, (j) => j === firstJobOf(jobId));
  return fromFirstJob.size > 0 ? [...fromFirstJob] : null;
}
