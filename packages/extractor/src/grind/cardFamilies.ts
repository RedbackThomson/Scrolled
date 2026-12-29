import type { GameDataSource, WzNodeTree } from '../parser';
import { childToNumber } from '../extractors/wzCoerce';
import { mobIdsIn } from '../extractors/extractMobs';

export interface MobFamilyInfo {
  /** `info/mbookID`: the mob whose Monster Book card this form counts toward. */
  mbookId: number | null;
  /** `info/revive`, one entry per mob released on death (repeats are kept). */
  revive: number[];
}

/**
 * Which carded mobs one kill of `mobId` counts toward. A form with an
 * `mbookID` counts as that mob; a carded mob that releases other carded mobs
 * counts as itself and each of them; an uncarded shell (a box, a transforming
 * form) counts only as what it releases.
 */
export function cardKills(
  mobId: number,
  info: MobFamilyInfo | undefined,
  carded: ReadonlySet<number>,
): number[] {
  const own = info?.mbookId ?? mobId;
  const released = (info?.revive ?? []).filter((id) => carded.has(id) && id !== mobId);
  if (released.length === 0) return [own];
  return carded.has(own) && !released.includes(own) ? [own, ...released] : released;
}

const CARD_IMAGE = 'Item.wz/Consume/0238.img';

/** Card families, read lazily from the game files as map extraction meets each spawned mob. */
export class CardFamilies {
  private readonly info = new Map<number, MobFamilyInfo | undefined>();

  private constructor(
    private readonly source: GameDataSource,
    private readonly carded: ReadonlySet<number>,
  ) {}

  /** Without the Monster Book card items every mob counts only as itself. */
  static async load(source: GameDataSource): Promise<CardFamilies> {
    const tree = await source.readImageTree(CARD_IMAGE, { maxDepth: 3 });
    const carded = new Set<number>();
    for (const item of tree?.children ?? []) {
      const info = item.children.find((c) => c.name === 'info');
      const mob = childToNumber(info, 'mob');
      if (mob !== null && mob > 0) carded.add(mob);
    }
    return new CardFamilies(source, carded);
  }

  async prepare(mobIds: Iterable<number>): Promise<void> {
    for (const id of mobIds) {
      if (this.info.has(id)) continue;
      const tree = await this.source.readImageTree(`Mob.wz/${String(id).padStart(7, '0')}.img`, {
        subtrees: ['info'],
        maxDepth: 3,
      });
      this.info.set(id, readFamilyInfo(tree?.children.find((c) => c.name === 'info')));
    }
  }

  /** Call `prepare` with the id first. */
  killsFor = (mobId: number): number[] => cardKills(mobId, this.info.get(mobId), this.carded);
}

function readFamilyInfo(info: WzNodeTree | undefined): MobFamilyInfo | undefined {
  if (!info) return undefined;
  const revive = info.children.find((c) => c.name === 'revive');
  return {
    mbookId: childToNumber(info, 'mbookID'),
    revive: revive ? mobIdsIn(revive.children) : [],
  };
}
