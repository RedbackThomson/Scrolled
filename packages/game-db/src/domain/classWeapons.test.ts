import { describe, expect, it } from 'vitest';
import { weaponTypesForJob, type ClassWeaponFacts } from './classWeapons';

// Shaped like a v83-era dataset: which skills name a weapon, and which
// classes each weapon type's class-locked weapons are locked to.
const SKILLS =
  '131:43 131:44 310:45 311:45 312:45 320:46 321:46 322:46 400:33 400:47 410:47 412:47 420:33 421:33 422:33 520:49 521:49 522:49';
const WEAPONS =
  'bow:4 claw:0 claw:8 crossbow:4 dagger:0 dagger:8 dagger:9 gun:0 gun:16 knuckle:16 one-handed-axe:0 one-handed-axe:1 one-handed-axe:8 one-handed-mace:0 one-handed-mace:1 one-handed-mace:3 one-handed-mace:9 one-handed-sword:0 one-handed-sword:1 one-handed-sword:8 one-handed-sword:9 polearm:-1 polearm:0 polearm:1 polearm:13 spear:0 spear:1 spear:13 staff:2 two-handed-axe:1 two-handed-axe:13 two-handed-mace:-1 two-handed-mace:0 two-handed-mace:1 two-handed-mace:9 two-handed-mace:13 two-handed-sword:0 two-handed-sword:1 two-handed-sword:13 wand:0 wand:2';

const FACTS: ClassWeaponFacts = {
  skillWeapons: SKILLS.split(' ').map((p) => {
    const [job, code] = p.split(':').map(Number);
    return { jobId: job!, code: code! };
  }),
  weaponJobs: WEAPONS.split(' ').map((p) => {
    const [equipType, job] = p.split(':');
    return { equipType: equipType!, requiredJob: Number(job) };
  }),
};

const JOBS = [
  0, 100, 110, 111, 112, 120, 121, 122, 130, 131, 132, 200, 210, 211, 212, 220, 221, 222, 230, 231,
  232, 300, 310, 311, 312, 320, 321, 322, 400, 410, 411, 412, 420, 421, 422, 500, 510, 511, 512,
  520, 521, 522,
];

const sword = ['one-handed-sword', 'two-handed-sword'];
const axe = ['one-handed-axe', 'two-handed-axe'];
const mace = ['one-handed-mace', 'two-handed-mace'];

const EXPECTED: Record<number, string[] | null> = {
  0: null,
  100: null,
  200: null,
  300: null,
  400: null,
  500: null,
  110: [...sword, ...axe],
  120: [...sword, ...mace],
  130: ['spear', 'polearm'],
  210: ['wand', 'staff'],
  220: ['wand', 'staff'],
  230: ['wand', 'staff'],
  310: ['bow'],
  320: ['crossbow'],
  410: ['claw'],
  420: ['dagger'],
  510: ['knuckle'],
  520: ['gun'],
};

describe('weapon types a class uses', () => {
  it.each(JOBS)('job %i', (job) => {
    const key = job % 100 === 0 ? job : Math.floor(job / 10) * 10;
    const got = weaponTypesForJob(job, FACTS);
    const want = EXPECTED[key];
    if (want === null) expect(got).toBeNull();
    else expect([...got!].sort()).toEqual([...want!].sort());
  });

  it('lets skills that name a weapon beat the fallback table', () => {
    const facts = { ...FACTS, skillWeapons: [...FACTS.skillWeapons, { jobId: 111, code: 30 }] };
    expect(weaponTypesForJob(112, facts)!.sort()).toEqual([...sword].sort());
  });

  it('gives no answer when the data has nothing to go on', () => {
    expect(weaponTypesForJob(910, { skillWeapons: [], weaponJobs: [] })).toBeNull();
  });
});
