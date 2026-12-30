import { actsAsBossSql } from '../queries/mobBosses';

/**
 * The fields a content rule (or an admin filter) can test, per entry type.
 * Each field is a vetted SQL expression over the row alias `t`; rules only
 * ever name a field id, so no user text reaches the SQL.
 */

export const CONTENT_TYPES = ['quest', 'mob', 'item', 'equip', 'weapon', 'map', 'npc'] as const;
export type ContentType = (typeof CONTENT_TYPES)[number];

/** Equips and weapons share the `equips` table, so both hide under one kind. */
export type HiddenKind = 'quest' | 'mob' | 'item' | 'equip' | 'map' | 'npc';

export interface ContentTypeDef {
  table: string;
  /** Extra condition that narrows a shared table to this type. */
  base?: string;
  hiddenKind: HiddenKind;
  label: string;
  one: string;
  many: string;
}

export const CONTENT_TYPE_DEFS: Record<ContentType, ContentTypeDef> = {
  quest: { table: 'quests', hiddenKind: 'quest', label: 'Quests', one: 'quest', many: 'quests' },
  mob: { table: 'mobs', hiddenKind: 'mob', label: 'Mobs', one: 'mob', many: 'mobs' },
  item: { table: 'items', hiddenKind: 'item', label: 'Items', one: 'item', many: 'items' },
  equip: {
    table: 'equips',
    base: 't.equip_type IS NULL',
    hiddenKind: 'equip',
    label: 'Equips',
    one: 'equip',
    many: 'equips',
  },
  weapon: {
    table: 'equips',
    base: 't.equip_type IS NOT NULL',
    hiddenKind: 'equip',
    label: 'Weapons',
    one: 'weapon',
    many: 'weapons',
  },
  map: { table: 'maps', hiddenKind: 'map', label: 'Maps', one: 'map', many: 'maps' },
  npc: { table: 'npcs', hiddenKind: 'npc', label: 'NPCs', one: 'NPC', many: 'NPCs' },
};

export type FieldKind = 'text' | 'number' | 'date' | 'bool';
export type FieldGroup = 'Text' | 'Numbers' | 'Dates' | 'Yes or no' | 'Links' | 'Calculated';

export interface ContentField {
  id: string;
  label: string;
  kind: FieldKind;
  group: FieldGroup;
  sql: string;
  /** Phrases for yes/no fields, so a rule reads as a sentence. */
  yes?: string;
  no?: string;
  /**
   * Set when matching the field's empty side means "we found nothing", which
   * proves little: scripts place many bosses and NPCs the files never mention.
   */
  absence?: 'no' | 'zero';
  help?: string;
  /** A text field with a short set of values, offered as a list to pick from. */
  choices?: true;
}

const text = (id: string, label: string, sql: string, extra: Partial<ContentField> = {}) =>
  ({ id, label, kind: 'text', group: 'Text', sql, ...extra }) as ContentField;
const num = (id: string, label: string, sql: string, extra: Partial<ContentField> = {}) =>
  ({ id, label, kind: 'number', group: 'Numbers', sql, ...extra }) as ContentField;
const bool = (
  id: string,
  label: string,
  sql: string,
  yes: string,
  no: string,
  extra: Partial<ContentField> = {},
) => ({ id, label, kind: 'bool', group: 'Yes or no', sql, yes, no, ...extra }) as ContentField;

const count = (sql: string) => `(SELECT COUNT(*) FROM ${sql})`;

const MOB_MAPS = count('(SELECT DISTINCT map_id FROM main.map_mobs mm WHERE mm.mob_id = t.id)');
const MOB_DROPS = count('main.mob_drops d WHERE d.mob_id = t.id');
const MOB_QUEST_KILLS = count(
  "main.quest_requirements r WHERE r.kind = 'mob' AND r.target_id = t.id",
);
// A string search over the stored JSON is far faster than json_each per row.
const MOB_SACKS = count(
  `main.consumable_specs cs WHERE cs.summon_mob_json IS NOT NULL
   AND instr(cs.summon_mob_json, '"mobId":' || t.id || ',') > 0`,
);
const MOB_SPAWNERS = count(
  '(SELECT DISTINCT parent_id FROM main.mob_summons ms WHERE ms.child_id = t.id)',
);
const DROPPED_BY = count('main.mob_drops d WHERE d.item_id = t.id');
const REWARDED_BY = count(
  "main.quest_rewards w WHERE w.kind = 'item' AND w.target_id = t.id AND COALESCE(w.amount, 1) > 0",
);
const SOLD_BY = count('main.content_shop_items s WHERE s.item_id = t.id');
const NAMED_SOURCES = count('main.content_source_items s WHERE s.item_id = t.id');
const NEEDED_BY = count(
  "main.quest_requirements r WHERE r.kind = 'item' AND r.target_id = t.id AND COALESCE(r.amount, 1) > 0",
);

function itemLike(prefix: 'item' | 'equip'): ContentField[] {
  return [
    num('droppedBy', 'mobs that drop it', DROPPED_BY, { group: 'Links', absence: 'zero' }),
    num('rewardedBy', 'quests that give it', REWARDED_BY, { group: 'Links', absence: 'zero' }),
    num('neededBy', 'quests that need it', NEEDED_BY, { group: 'Links' }),
    num('soldBy', 'NPCs that sell it', SOLD_BY, { group: 'Links' }),
    num('namedSources', 'sources you named', NAMED_SOURCES, { group: 'Links' }),
    bool(
      'knownSource',
      'known source',
      `(${DROPPED_BY} + ${REWARDED_BY} + ${SOLD_BY} + ${NAMED_SOURCES}) > 0`,
      'has a known source',
      'has no known source',
      {
        group: 'Links',
        absence: 'no',
        help: 'A source is a mob drop, a quest reward, a shop or a source you named. The game files hold no shops or crafting.',
      },
    ),
    bool('questItem', 'quest item', 't.quest_item = 1', 'is a quest item', 'is not a quest item'),
    bool('cash', 'cash', 't.cash = 1', `is a cash ${prefix}`, `is not a cash ${prefix}`),
  ];
}

function equipFields(): ContentField[] {
  return [
    text('name', 'name', 't.name'),
    text('slot', 'slot', 't.slot', { choices: true }),
    num('level', 'required level', 't.required_level'),
    num('requiredJob', 'job requirement code', 't.required_job'),
    num('attack', 'attack', 't.attack'),
    num('magicAttack', 'magic attack', 't.magic_attack'),
    num('slots', 'upgrade slots', 't.upgrade_slots'),
    ...itemLike('equip'),
  ];
}

export const CONTENT_FIELDS: Record<ContentType, ContentField[]> = {
  quest: [
    text('name', 'name', 't.name'),
    text('area', 'area', 't.parent', { choices: true }),
    num('level', 'required level', 't.required_level'),
    num('exp', 'EXP reward', 't.reward_exp'),
    num('meso', 'meso reward', 't.reward_meso'),
    num('maxLevel', 'maximum level', 't.max_level'),
    {
      id: 'ends',
      label: 'end date',
      kind: 'date',
      group: 'Dates',
      sql: 't.available_until',
    },
    {
      id: 'starts',
      label: 'start date',
      kind: 'date',
      group: 'Dates',
      sql: 't.available_from',
    },
    bool(
      'jobs',
      'limited to certain jobs',
      "(t.required_jobs_json IS NOT NULL AND t.required_jobs_json NOT IN ('[]', '[0]'))",
      'is limited to certain jobs',
      'is open to every job',
    ),
    bool(
      'npcPlaceholder',
      'start NPC is a placeholder',
      '(SELECT n.placeholder_name FROM main.npcs n WHERE n.id = t.start_npc_id) = 1',
      'start NPC is a placeholder',
      'start NPC is not a placeholder',
      {
        group: 'Links',
        help: 'The importer adds a placeholder when the game files use an NPC they never define.',
      },
    ),
    bool(
      'npcOnMap',
      'start NPC on a map',
      'EXISTS (SELECT 1 FROM main.map_npcs mn WHERE mn.npc_id = t.start_npc_id)',
      'start NPC appears on a map',
      'start NPC appears on no map',
      { group: 'Links', absence: 'no' },
    ),
    num(
      'needs',
      'quests it needs',
      count("main.quest_requirements r WHERE r.quest_id = t.id AND r.kind = 'questPre'"),
      { group: 'Links' },
    ),
    num(
      'neededBy',
      'quests that need it',
      count("main.quest_requirements r WHERE r.kind = 'questPre' AND r.target_id = t.id"),
      { group: 'Links' },
    ),
  ],
  mob: [
    text('name', 'name', 't.name'),
    num('level', 'level', 't.level'),
    num('hp', 'HP', 't.hp'),
    num('exp', 'EXP', 't.exp'),
    bool('boss', 'boss', actsAsBossSql('t'), 'is a boss', 'is not a boss', {
      help: 'Flagged bosses that respawn in groups like field mobs count as ordinary, unless you corrected the flag.',
    }),
    num('maps', 'maps it appears on', MOB_MAPS, { group: 'Links', absence: 'zero' }),
    num('drops', 'items it drops', MOB_DROPS, { group: 'Links', absence: 'zero' }),
    num('questKills', 'quests that ask you to kill it', MOB_QUEST_KILLS, { group: 'Links' }),
    num('summonItems', 'items that summon it', MOB_SACKS, { group: 'Links', absence: 'zero' }),
    num('spawnedBy', 'mobs that summon or revive into it', MOB_SPAWNERS, {
      group: 'Links',
      absence: 'zero',
    }),
    num('expPerHp', 'EXP per HP', 'CAST(t.exp AS REAL) / NULLIF(t.hp, 0)', {
      group: 'Calculated',
    }),
    num(
      'evidence',
      'kinds of evidence it is in the game',
      `((${MOB_MAPS}) > 0) + ((${MOB_DROPS}) > 0) + ((${MOB_QUEST_KILLS}) > 0) + ((${MOB_SACKS}) > 0) + ((${MOB_SPAWNERS}) > 0)`,
      {
        group: 'Calculated',
        absence: 'zero',
        help: 'Counts maps, drops, quest kills, summoning items and mobs that spawn it.',
      },
    ),
  ],
  item: [
    text('name', 'name', 't.name'),
    text('category', 'category', 't.category', { choices: true }),
    ...itemLike('item'),
  ],
  equip: equipFields(),
  weapon: [text('weaponType', 'weapon type', 't.equip_type', { choices: true }), ...equipFields()],
  map: [
    text('name', 'name', "COALESCE(t.name, '')"),
    text('area', 'area', 't.street_name', { choices: true }),
    bool('named', 'has a name', "COALESCE(t.name, '') <> ''", 'has a name', 'has no name'),
    num(
      'mobs',
      'kinds of mob on it',
      count('(SELECT DISTINCT mob_id FROM main.map_mobs mm WHERE mm.map_id = t.id)'),
      { group: 'Links', absence: 'zero' },
    ),
    num('npcs', 'NPCs on it', count('main.map_npcs mn WHERE mn.map_id = t.id'), {
      group: 'Links',
      absence: 'zero',
    }),
    bool(
      'worldMap',
      'on the world map',
      'EXISTS (SELECT 1 FROM main.world_map_marker_maps w WHERE w.map_id = t.id)',
      'is on the world map',
      'is not on the world map',
      { group: 'Links', absence: 'no' },
    ),
    num(
      'namedLinks',
      'named maps that lead to it',
      count(
        `(SELECT DISTINCT p.map_id FROM main.map_portals p JOIN main.maps s ON s.id = p.map_id
          WHERE p.target_map_id = t.id AND COALESCE(s.name, '') <> '')`,
      ),
      { group: 'Links', absence: 'zero' },
    ),
  ],
  npc: [
    text('name', 'name', 't.name'),
    bool(
      'placeholder',
      'placeholder',
      't.placeholder_name = 1',
      'is a placeholder',
      'is not a placeholder',
      { help: 'The importer adds a placeholder when the game files use an NPC they never define.' },
    ),
    num('maps', 'maps it appears on', count('main.map_npcs mn WHERE mn.npc_id = t.id'), {
      group: 'Links',
      absence: 'zero',
    }),
    num('starts', 'quests it starts', count('main.quests q WHERE q.start_npc_id = t.id'), {
      group: 'Links',
    }),
  ],
};

export function findField(type: ContentType, id: string): ContentField | undefined {
  return CONTENT_FIELDS[type].find((f) => f.id === id);
}
