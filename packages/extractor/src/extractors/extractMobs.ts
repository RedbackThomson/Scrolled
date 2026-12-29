import type { GameDataSource, WzNodeTree } from '../parser';
import { nodeToNumber, pathToNumber, scalarToNumber } from './wzCoerce';
import type {
  MobBookMapRecord,
  MobDropRecord,
  MobRecord,
  MobSummonRecord,
} from '@scrolled/game-db/db';
import { createLogger } from '@scrolled/game-db/lib/logger';
import type { ProgressFn } from '@scrolled/game-db/lib/progress';
import { pickSprite } from './sprites';
import { buildMobStringIndex } from './stringIndex';

const log = createLogger('extract-mobs');

/**
 * Candidates for a mob's display sprite. `stand/0` covers most regular
 * monsters; flying / boss mobs often skip stand entirely so we fall back
 * through their alternate idle animations.
 */
const MOB_SPRITE_CANDIDATES = ['stand/0', 'move/0', 'fly/0', 'regen/0', 'jump/0'];

/** The mob skill whose levels list the mobs it summons. */
const SUMMON_SKILL_ID = 200;

export interface ExtractMobsResult {
  mobs: MobRecord[];
  /** Possible drops per mob from `String.wz/MonsterBook.img/<id>/reward`. */
  drops: MobDropRecord[];
  /** Maps the monster book lists per mob, from `String.wz/MonsterBook.img/<id>/map`. */
  bookMaps: MobBookMapRecord[];
  /** Mobs spawned by another mob: on death (`info/revive`) or by its summon skill. */
  summons: MobSummonRecord[];
  skipped: { reason: string; path: string }[];
}

/**
 * Walk `Mob.wz` (each top-level `<id>.img` is one monster), join names from
 * `String.wz/Mob.img/<id>/name`, and emit normalized `MobRecord`s.
 *
 * Mob sprites would live deeper inside each image (e.g. `<id>.img/stand/0` and
 * other animation states); decoding them is deferred to a later phase since
 * sprites aren't required for browsing.
 */
export async function extractMobs(
  source: GameDataSource,
  opts: { onProgress?: ProgressFn } = {},
): Promise<ExtractMobsResult> {
  const mobs: MobRecord[] = [];
  const drops: MobDropRecord[] = [];
  const bookMaps: MobBookMapRecord[] = [];
  const summons: MobSummonRecord[] = [];
  const skipped: { reason: string; path: string }[] = [];

  const root = await source.listChildren('Mob.wz');
  if (root.length === 0) {
    log.debug('Mob.wz absent or empty');
    return { mobs, drops, bookMaps, summons, skipped };
  }

  // Discovery — each child of Mob.wz is a `<id>.img`.
  const imgs = root.filter((n) => /^(\d+)\.img$/.test(n.name));
  const total = imgs.length;
  log.info('discovery complete', { totalMobs: total });

  const strings = await buildMobStringIndex(source);
  const summonLists = await readSummonSkillLevels(source);

  let processed = 0;
  for (const img of imgs) {
    const idMatch = img.name.match(/^(\d+)\.img$/);
    if (!idMatch) continue;
    const id = Number(idMatch[1]);

    opts.onProgress?.({
      phase: 'Extracting mobs',
      current: processed,
      total,
      detail: `${img.name}`,
    });

    const infoPath = `${img.fullPath}/info`;
    const [levelN, hpN, mpN, expN, bossN, elemN, mdefN, pdefN, evaN, accN] = await Promise.all([
      pathToNumber(source, `${infoPath}/level`),
      pathToNumber(source, `${infoPath}/maxHP`),
      pathToNumber(source, `${infoPath}/maxMP`),
      pathToNumber(source, `${infoPath}/exp`),
      pathToNumber(source, `${infoPath}/boss`),
      source.getNode(`${infoPath}/elemAttr`),
      pathToNumber(source, `${infoPath}/MDDamage`),
      pathToNumber(source, `${infoPath}/PDDamage`),
      pathToNumber(source, `${infoPath}/eva`),
      pathToNumber(source, `${infoPath}/acc`),
    ]);

    // Kept even for nameless mobs: a nameless spawner still makes its summons reachable.
    summons.push(...(await readMobSummons(source, id, infoPath, summonLists)));

    const name = strings.get(id)?.name ?? null;
    if (!name) {
      skipped.push({ reason: 'no localized name', path: img.fullPath });
      log.warn('missing mob string', { id, sourcePath: img.fullPath });
      processed += 1;
      continue;
    }

    const { iconPath, iconData } = await pickSprite(source, img.fullPath, MOB_SPRITE_CANDIDATES);

    mobs.push({
      id,
      name,
      level: levelN,
      hp: hpN,
      mp: mpN,
      exp: expN,
      isBoss: bossN === 1,
      elementAttack: typeof elemN?.scalar === 'string' ? elemN.scalar : null,
      elementDefensesJson: null,
      magicDefense: mdefN,
      physicalDefense: pdefN,
      avoidability: evaN,
      accuracy: accN,
      iconPath,
      iconData,
      sourcePath: img.fullPath,
    });

    // Drop possibilities live in String.wz/MonsterBook.img/<id>/reward. Each
    // reward child is an integer leaf containing an item or equip ID. The
    // node may be absent for mobs that have no Monster Book entry — that's
    // expected and not an error.
    const rewardChildren = await source.listChildren(`String.wz/MonsterBook.img/${id}/reward`);
    for (const r of rewardChildren) {
      const itemId = typeof r.scalar === 'number' ? r.scalar : Number(r.scalar);
      if (Number.isFinite(itemId) && itemId > 0) {
        drops.push({ mobId: id, itemId });
      }
    }

    const mapChildren = await source.listChildren(`String.wz/MonsterBook.img/${id}/map`);
    for (const c of mapChildren) {
      const mapId = scalarToNumber(c.scalar);
      if (mapId !== null && mapId >= 0) bookMaps.push({ mobId: id, mapId });
    }

    processed += 1;
  }

  opts.onProgress?.({ phase: 'Extracting mobs', current: processed, total });
  log.info('extraction complete', {
    count: mobs.length,
    drops: drops.length,
    bookMaps: bookMaps.length,
    summons: summons.length,
    skipped: skipped.length,
  });
  return { mobs, drops, bookMaps, summons, skipped };
}

/** Summoned mob ids per level of the summon skill, from `Skill.wz/MobSkill.img/200/level/<n>`. */
async function readSummonSkillLevels(source: GameDataSource): Promise<Map<number, number[]>> {
  const out = new Map<number, number[]>();
  const tree = await source.readImageTree('Skill.wz/MobSkill.img', {
    subtrees: [String(SUMMON_SKILL_ID)],
    maxDepth: 4,
  });
  const skill = tree?.children.find((c) => c.name === String(SUMMON_SKILL_ID));
  const levels = skill?.children.find((c) => c.name === 'level');
  for (const level of levels?.children ?? []) {
    const n = Number(level.name);
    if (!Number.isInteger(n)) continue;
    out.set(n, mobIdsIn(level.children));
  }
  return out;
}

// Spawn lists are numbered children (`0`, `1`, …) beside unrelated props like `limit` or `x`.
export function mobIdsIn(nodes: Pick<WzNodeTree, 'name' | 'scalar'>[]): number[] {
  return nodes
    .filter((n) => /^\d+$/.test(n.name))
    .map((n) => nodeToNumber(n))
    .filter((v): v is number => v !== null && v > 0);
}

async function readMobSummons(
  source: GameDataSource,
  parentId: number,
  infoPath: string,
  summonLists: Map<number, number[]>,
): Promise<MobSummonRecord[]> {
  const out: MobSummonRecord[] = [];
  const add = (childId: number, kind: MobSummonRecord['kind'], count: number) => {
    const existing = out.find((s) => s.childId === childId && s.kind === kind);
    if (existing) existing.count = Math.max(existing.count, count);
    else out.push({ parentId, childId, kind, count });
  };
  // Repeats within one list mean several at once (a house releasing six fish).
  const tally = (ids: number[]) => {
    const counts = new Map<number, number>();
    for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
    return counts;
  };
  const revive = mobIdsIn(await source.listChildren(`${infoPath}/revive`));
  for (const [childId, count] of tally(revive)) add(childId, 'revive', count);
  for (const entry of await source.listChildren(`${infoPath}/skill`)) {
    const [skillId, level] = await Promise.all([
      pathToNumber(source, `${entry.fullPath}/skill`),
      pathToNumber(source, `${entry.fullPath}/level`),
    ]);
    if (skillId !== SUMMON_SKILL_ID || level === null) continue;
    for (const [childId, count] of tally(summonLists.get(level) ?? [])) {
      add(childId, 'summon', count);
    }
  }
  return out;
}
