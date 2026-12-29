import type { GameDataSource } from '../parser';
import { pathToNumber, scalarToNumber } from './wzCoerce';
import type { MobBookMapRecord, MobDropRecord, MobRecord } from '@scrolled/game-db/db';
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

export interface ExtractMobsResult {
  mobs: MobRecord[];
  /** Possible drops per mob from `String.wz/MonsterBook.img/<id>/reward`. */
  drops: MobDropRecord[];
  /** Maps the monster book lists per mob, from `String.wz/MonsterBook.img/<id>/map`. */
  bookMaps: MobBookMapRecord[];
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
  const skipped: { reason: string; path: string }[] = [];

  const root = await source.listChildren('Mob.wz');
  if (root.length === 0) {
    log.debug('Mob.wz absent or empty');
    return { mobs, drops, bookMaps, skipped };
  }

  // Discovery — each child of Mob.wz is a `<id>.img`.
  const imgs = root.filter((n) => /^(\d+)\.img$/.test(n.name));
  const total = imgs.length;
  log.info('discovery complete', { totalMobs: total });

  const strings = await buildMobStringIndex(source);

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
    skipped: skipped.length,
  });
  return { mobs, drops, bookMaps, skipped };
}
