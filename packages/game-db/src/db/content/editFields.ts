import { ELEMENT_NAMES } from '../../domain/mobElements';
import { CONTENT_TYPE_DEFS, type ContentType } from './fields';

/**
 * Every stored value an author may correct, per entry type. The admin panel
 * builds its controls from this list and applying a rules file checks each
 * correction against it, so a value the list doesn't allow never reaches SQL.
 */

export type EditKind =
  | 'text'
  | 'longText'
  | 'int'
  | 'decimal'
  | 'bool'
  | 'date'
  | 'choice'
  | 'ref'
  | 'jobs'
  | 'equipJobs'
  | 'elements';

export type EditGroup =
  | 'Basics'
  | 'People and places'
  | 'Requirements'
  | 'Rewards'
  | 'Stats'
  | 'Bonuses'
  | 'Element bonus'
  | 'Rules for the item'
  | 'Dates';

export const EDIT_GROUP_ORDER: readonly EditGroup[] = [
  'Basics',
  'People and places',
  'Requirements',
  'Rewards',
  'Stats',
  'Bonuses',
  'Element bonus',
  'Rules for the item',
  'Dates',
];

export interface EditField {
  /** Matches the rule field with the same meaning, so older files keep working. */
  id: string;
  label: string;
  group: EditGroup;
  column: string;
  kind: EditKind;
  min?: number;
  max?: number;
  /** The value can be cleared, which is different from zero. */
  nullable: boolean;
  /** What a `ref` field points at. */
  ref?: ContentType;
  /** Shown beside the control, e.g. a unit. */
  unit?: string;
  help?: string;
}

const INT_MAX = 2_147_483_647;
const MAX_LEVEL = 255;
const SHORT_TEXT = 200;
const LONG_TEXT = 2000;

type Extra = Partial<Omit<EditField, 'id' | 'label' | 'column' | 'kind'>>;

const field =
  (kind: EditKind, defaults: Extra) =>
  (id: string, label: string, column: string, extra: Extra = {}): EditField => ({
    id,
    label,
    column,
    kind,
    group: 'Basics',
    nullable: true,
    ...defaults,
    ...extra,
  });

const text = field('text', {});
const longText = field('longText', {});
const choice = field('choice', {});
const int = field('int', { min: 0, max: INT_MAX, group: 'Stats' });
const level = field('int', { min: 0, max: MAX_LEVEL, group: 'Requirements' });
const flag = field('bool', { nullable: false, group: 'Rules for the item' });
const date = field('date', { group: 'Dates' });
const ref = (id: string, label: string, column: string, to: ContentType): EditField => ({
  id,
  label,
  column,
  kind: 'ref',
  ref: to,
  group: 'People and places',
  nullable: true,
});

const name = text('name', 'name', 'name', { nullable: false });

function itemRules(withDropBlock: boolean): EditField[] {
  return [
    flag('cash', 'cash', 'cash'),
    flag('questItem', 'quest item', 'quest_item'),
    flag('tradeBlock', 'can’t be traded', 'trade_block'),
    flag('accountSharable', 'shared across the account', 'account_sharable'),
    flag('onlyOne', 'one per character', 'only_one'),
    flag('timeLimited', 'time limited', 'time_limited'),
    flag('expireOnLogout', 'gone on logout', 'expire_on_logout'),
    flag('pickupBlock', 'can’t be picked up', 'pickup_block'),
    flag('notSale', 'can’t be sold', 'not_sale'),
    ...(withDropBlock ? [flag('dropBlock', 'can’t be dropped', 'drop_block')] : []),
  ];
}

function equipFields(weapon: boolean): EditField[] {
  const bonus = (id: string, label: string, column: string) =>
    int(id, label, column, { min: -INT_MAX, group: 'Bonuses' });
  return [
    name,
    longText('description', 'description', 'description'),
    choice('slot', 'slot', 'slot'),
    choice('category', 'category', 'category'),
    ...(weapon ? [choice('weaponType', 'weapon type', 'equip_type', { nullable: false })] : []),
    level('level', 'required level', 'required_level'),
    int('requiredStr', 'required STR', 'required_str', { group: 'Requirements' }),
    int('requiredDex', 'required DEX', 'required_dex', { group: 'Requirements' }),
    int('requiredInt', 'required INT', 'required_int', { group: 'Requirements' }),
    int('requiredLuk', 'required LUK', 'required_luk', { group: 'Requirements' }),
    {
      id: 'requiredJob',
      label: 'class',
      column: 'required_job',
      kind: 'equipJobs',
      group: 'Requirements',
      nullable: true,
    },
    int('attack', 'attack', 'attack'),
    int('magicAttack', 'magic attack', 'magic_attack'),
    int('defense', 'defense', 'defense'),
    int('magicDefense', 'magic defense', 'magic_defense'),
    int('accuracy', 'accuracy', 'accuracy'),
    int('avoidability', 'avoidability', 'avoidability'),
    int('slots', 'upgrade slots', 'upgrade_slots', { max: 255 }),
    bonus('incStr', 'STR', 'inc_str'),
    bonus('incDex', 'DEX', 'inc_dex'),
    bonus('incInt', 'INT', 'inc_int'),
    bonus('incLuk', 'LUK', 'inc_luk'),
    bonus('incHp', 'HP', 'inc_hp'),
    bonus('incMp', 'MP', 'inc_mp'),
    bonus('incSpeed', 'speed', 'inc_speed'),
    bonus('incJump', 'jump', 'inc_jump'),
    ...(weapon
      ? (
          [
            ['elementDefault', 'every element', 'element_bonus_default'],
            ['elementFire', 'fire', 'element_bonus_fire'],
            ['elementIce', 'ice', 'element_bonus_ice'],
            ['elementLightning', 'lightning', 'element_bonus_lightning'],
            ['elementPoison', 'poison', 'element_bonus_poison'],
          ] as const
        ).map(([id, label, column]) =>
          int(id, label, column, { min: 0, max: 1000, unit: '%', group: 'Element bonus' }),
        )
      : []),
    ...itemRules(false),
    flag('equipTradeBlock', 'can’t be traded once worn', 'equip_trade_block'),
  ];
}

export const EDIT_FIELDS: Record<ContentType, EditField[]> = {
  quest: [
    name,
    choice('area', 'area', 'parent'),
    longText('description', 'description', 'description'),
    ref('startNpc', 'start NPC', 'start_npc_id', 'npc'),
    ref('endNpc', 'end NPC', 'end_npc_id', 'npc'),
    level('level', 'required level', 'required_level'),
    level('maxLevel', 'maximum level', 'max_level'),
    {
      id: 'jobs',
      label: 'jobs',
      column: 'required_jobs_json',
      kind: 'jobs',
      group: 'Requirements',
      nullable: true,
    },
    int('exp', 'EXP reward', 'reward_exp', { group: 'Rewards' }),
    int('meso', 'meso reward', 'reward_meso', { group: 'Rewards' }),
    int('fame', 'fame reward', 'reward_fame', { min: -1000, max: 1000, group: 'Rewards' }),
    int('repeatWait', 'wait before repeating', 'repeat_wait', {
      group: 'Requirements',
      unit: 'minutes',
    }),
    date('starts', 'start date', 'available_from'),
    date('ends', 'end date', 'available_until'),
  ],
  mob: [
    name,
    int('level', 'level', 'level', { max: MAX_LEVEL }),
    int('hp', 'HP', 'hp'),
    int('mp', 'MP', 'mp'),
    int('exp', 'EXP', 'exp'),
    flag('boss', 'boss', 'is_boss', { group: 'Basics' }),
    {
      id: 'elements',
      label: 'elements',
      column: 'element_attack',
      kind: 'elements',
      group: 'Stats',
      nullable: true,
    },
    int('physicalDefense', 'weapon defense', 'physical_defense'),
    int('magicDefense', 'magic defense', 'magic_defense'),
    int('accuracy', 'accuracy', 'accuracy'),
    int('avoidability', 'avoidability', 'avoidability'),
  ],
  item: [
    name,
    longText('description', 'description', 'description'),
    choice('category', 'category', 'category'),
    choice('subcategory', 'subcategory', 'subcategory'),
    level('level', 'required level', 'required_level'),
    int('price', 'sell price', 'price', { group: 'Basics', unit: 'mesos' }),
    int('stackSize', 'stack size', 'stack_size', { min: 1, group: 'Basics' }),
    ...itemRules(true),
    flag('tradeAvailable', 'can be made tradable', 'trade_available'),
  ],
  equip: equipFields(false),
  weapon: equipFields(true),
  map: [
    text('name', 'name', 'name'),
    choice('area', 'area', 'street_name'),
    ref('returnMap', 'return map', 'return_map_id', 'map'),
    ref('forcedReturnMap', 'forced return map', 'forced_return_map_id', 'map'),
    {
      id: 'mobRate',
      label: 'mob spawn rate',
      column: 'mob_rate',
      kind: 'decimal',
      min: 0,
      max: 10,
      group: 'Basics',
      nullable: true,
    },
  ],
  npc: [
    name,
    longText('description', 'description', 'description'),
    flag('placeholder', 'placeholder', 'placeholder_name', {
      group: 'Basics',
      help: 'The importer adds a placeholder when the game files use an NPC they never define.',
    }),
  ],
};

export function findEditField(type: ContentType, id: string): EditField | undefined {
  return EDIT_FIELDS[type].find((f) => f.id === id);
}

/** Every `table.column` a value correction may write. */
export const EDITABLE_COLUMNS: ReadonlySet<string> = new Set(
  Object.entries(EDIT_FIELDS).flatMap(([type, fields]) =>
    fields.map((f) => `${CONTENT_TYPE_DEFS[type as ContentType].table}.${f.column}`),
  ),
);

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})(T\d{2}:\d{2})?$/;
const ELEMENTS_RE = new RegExp(`^([${Object.keys(ELEMENT_NAMES).join('')}][123])*$`);

/** Why a value can't go in this field, or null when it can. */
export function invalidReason(f: EditField, v: string | number | null): string | null {
  if (v === null) return f.nullable ? null : `${f.label} can’t be empty`;
  const range = (n: number) =>
    (f.min !== undefined && n < f.min) || (f.max !== undefined && n > f.max)
      ? `${f.label} must be from ${f.min} to ${f.max}`
      : null;
  switch (f.kind) {
    case 'text':
    case 'choice':
    case 'longText': {
      if (typeof v !== 'string') return `${f.label} must be text`;
      if (!f.nullable && !v.trim()) return `${f.label} can’t be empty`;
      const max = f.kind === 'longText' ? LONG_TEXT : SHORT_TEXT;
      return v.length > max ? `${f.label} is longer than ${max} characters` : null;
    }
    case 'int':
      return typeof v === 'number' && Number.isInteger(v)
        ? range(v)
        : `${f.label} must be a whole number`;
    case 'decimal':
      return typeof v === 'number' && Number.isFinite(v) ? range(v) : `${f.label} must be a number`;
    case 'bool':
      return v === 0 || v === 1 ? null : `${f.label} must be yes or no`;
    case 'ref':
      return typeof v === 'number' && Number.isInteger(v) && v >= 0
        ? null
        : `${f.label} must name an entry`;
    case 'date': {
      const m = typeof v === 'string' ? DATE_RE.exec(v) : null;
      if (!m) return `${f.label} must be a date`;
      const d = new Date(`${m[1]}-${m[2]}-${m[3]}T00:00:00Z`);
      return d.getUTCDate() === Number(m[3]) ? null : `${f.label} must be a real date`;
    }
    case 'jobs': {
      if (typeof v !== 'string') return `${f.label} must be a list of jobs`;
      try {
        const list: unknown = JSON.parse(v);
        return Array.isArray(list) && list.every((j) => Number.isInteger(j) && j >= 0)
          ? null
          : `${f.label} must be a list of jobs`;
      } catch {
        return `${f.label} must be a list of jobs`;
      }
    }
    case 'equipJobs':
      return typeof v === 'number' && Number.isInteger(v) && v >= -1 && v <= 31
        ? null
        : `${f.label} must be a set of classes`;
    case 'elements':
      return typeof v === 'string' && ELEMENTS_RE.test(v) ? null : `${f.label} aren’t readable`;
  }
}
