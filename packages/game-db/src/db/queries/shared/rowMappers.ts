import type { Row } from '../../sqlite';
import type {
  EquipRecord,
  ItemListRow,
  ItemRecord,
  JobRecord,
  MapRecord,
  MobView,
  NpcRecord,
  QuestRecord,
  SkillLevelRecord,
  SkillRecord,
} from '../../types';

export interface ItemRow extends Row {
  id: number;
  name: string;
  description: string | null;
  category: string | null;
  subcategory: string | null;
  icon_path: string | null;
  icon_data: Uint8Array | null;
  price: number | null;
  stack_size: number | null;
  required_level: number | null;
  cash: number;
  trade_block: number;
  account_sharable: number;
  only_one: number;
  quest_item: number;
  time_limited: number;
  expire_on_logout: number;
  pickup_block: number;
  not_sale: number;
  drop_block: number;
  trade_available: number;
  source_path: string;
  string_path: string;
  string_category: string | null;
}

/** ItemRow plus the consumable-effect columns `listItems` LEFT JOINs from
 *  `consumable_specs` (aliased `cs`). All null for non-consumables. */
export interface ItemListRowSql extends ItemRow {
  recovery_hp: number | null;
  recovery_mp: number | null;
  buff_duration_seconds: number | null;
  buff_weapon_attack: number | null;
  buff_speed: number | null;
  buff_jump: number | null;
  is_chair: number;
}

export interface EquipRow extends Row {
  id: number;
  name: string;
  description: string | null;
  slot: string | null;
  category: string | null;
  required_level: number | null;
  required_str: number | null;
  required_dex: number | null;
  required_int: number | null;
  required_luk: number | null;
  required_job: number | null;
  attack: number | null;
  magic_attack: number | null;
  defense: number | null;
  magic_defense: number | null;
  accuracy: number | null;
  avoidability: number | null;
  upgrade_slots: number | null;
  inc_str: number | null;
  inc_dex: number | null;
  inc_int: number | null;
  inc_luk: number | null;
  inc_hp: number | null;
  inc_mp: number | null;
  inc_speed: number | null;
  inc_jump: number | null;
  element_bonus_default: number | null;
  element_bonus_fire: number | null;
  element_bonus_ice: number | null;
  element_bonus_lightning: number | null;
  element_bonus_poison: number | null;
  cash: number;
  equip_type: string | null;
  trade_block: number;
  equip_trade_block: number;
  account_sharable: number;
  only_one: number;
  quest_item: number;
  time_limited: number;
  expire_on_logout: number;
  pickup_block: number;
  not_sale: number;
  icon_path: string | null;
  icon_data: Uint8Array | null;
  source_path: string;
  string_path: string;
  string_category: string | null;
}

export interface MobRow extends Row {
  id: number;
  name: string;
  level: number | null;
  hp: number | null;
  mp: number | null;
  exp: number | null;
  is_boss: number;
  acts_as_boss: number;
  element_attack: string | null;
  element_defenses_json: string | null;
  magic_defense: number | null;
  physical_defense: number | null;
  avoidability: number | null;
  accuracy: number | null;
  icon_path: string | null;
  icon_data: Uint8Array | null;
  source_path: string;
}

export interface NpcRow extends Row {
  id: number;
  name: string;
  description: string | null;
  icon_path: string | null;
  icon_data: Uint8Array | null;
  source_path: string;
  placeholder_name: number;
}

export interface MapRow extends Row {
  id: number;
  name: string | null;
  street_name: string | null;
  return_map_id: number | null;
  forced_return_map_id: number | null;
  field_limit: number | null;
  mob_rate: number | null;
  minimap_path: string | null;
  minimap_data: Uint8Array | null;
  minimap_center_x: number | null;
  minimap_center_y: number | null;
  minimap_width: number | null;
  minimap_height: number | null;
  minimap_mag: number | null;
  map_mark: string | null;
  source_path: string;
}

export interface QuestRow extends Row {
  id: number;
  name: string;
  parent: string | null;
  description: string | null;
  start_npc_id: number | null;
  end_npc_id: number | null;
  required_level: number | null;
  max_level: number | null;
  required_jobs_json: string | null;
  repeat_wait: number | null;
  available_from: string | null;
  available_until: string | null;
  reward_exp: number | null;
  reward_meso: number | null;
  reward_fame: number | null;
  source_path: string;
}

export function rowToItem(r: ItemRow): ItemRecord {
  return {
    id: r.id,
    name: r.name,
    description: r.description,
    category: r.category,
    subcategory: r.subcategory,
    iconPath: r.icon_path,
    iconData: r.icon_data,
    price: r.price,
    stackSize: r.stack_size,
    requiredLevel: r.required_level,
    cash: r.cash === 1,
    tradeBlock: r.trade_block === 1,
    accountSharable: r.account_sharable === 1,
    only: r.only_one === 1,
    quest: r.quest_item === 1,
    timeLimited: r.time_limited === 1,
    expireOnLogout: r.expire_on_logout === 1,
    pickupBlock: r.pickup_block === 1,
    notSale: r.not_sale === 1,
    dropBlock: r.drop_block === 1,
    tradeAvailable: r.trade_available === 1,
    sourcePath: r.source_path,
    stringPath: r.string_path,
    stringCategory: r.string_category,
  };
}

export function rowToItemListRow(r: ItemListRowSql): ItemListRow {
  return {
    ...rowToItem(r),
    recoveryHp: r.recovery_hp,
    recoveryMp: r.recovery_mp,
    buffDurationSeconds: r.buff_duration_seconds,
    buffWeaponAttack: r.buff_weapon_attack,
    buffSpeed: r.buff_speed,
    buffJump: r.buff_jump,
    isChair: r.is_chair === 1,
  };
}

export function rowToMob(r: MobRow): MobView {
  return {
    id: r.id,
    name: r.name,
    level: r.level,
    hp: r.hp,
    mp: r.mp,
    exp: r.exp,
    isBoss: r.is_boss === 1,
    actsAsBoss: r.acts_as_boss === 1,
    elementAttack: r.element_attack,
    elementDefensesJson: r.element_defenses_json,
    magicDefense: r.magic_defense,
    physicalDefense: r.physical_defense,
    avoidability: r.avoidability,
    accuracy: r.accuracy,
    iconPath: r.icon_path,
    iconData: r.icon_data,
    sourcePath: r.source_path,
  };
}

export function rowToNpc(r: NpcRow): NpcRecord {
  return {
    id: r.id,
    name: r.name,
    description: r.description,
    iconPath: r.icon_path,
    iconData: r.icon_data,
    sourcePath: r.source_path,
    placeholderName: r.placeholder_name === 1,
  };
}

export function rowToMap(r: MapRow): MapRecord {
  return {
    id: r.id,
    name: r.name,
    streetName: r.street_name,
    returnMapId: r.return_map_id,
    forcedReturnMapId: r.forced_return_map_id,
    fieldLimit: r.field_limit,
    mobRate: r.mob_rate,
    minimapPath: r.minimap_path,
    minimapData: r.minimap_data,
    minimapCenterX: r.minimap_center_x,
    minimapCenterY: r.minimap_center_y,
    minimapWidth: r.minimap_width,
    minimapHeight: r.minimap_height,
    minimapMag: r.minimap_mag,
    mapMark: r.map_mark,
    sourcePath: r.source_path,
  };
}

function parseJobList(json: string | null): number[] | null {
  if (json === null) return null;
  const parsed: unknown = JSON.parse(json);
  return Array.isArray(parsed) ? parsed.filter((v): v is number => typeof v === 'number') : null;
}

export function rowToQuest(r: QuestRow): QuestRecord {
  return {
    id: r.id,
    name: r.name,
    parent: r.parent,
    description: r.description,
    startNpcId: r.start_npc_id,
    endNpcId: r.end_npc_id,
    requiredLevel: r.required_level,
    maxLevel: r.max_level,
    requiredJobs: parseJobList(r.required_jobs_json),
    repeatWait: r.repeat_wait,
    availableFrom: r.available_from,
    availableUntil: r.available_until,
    rewardExp: r.reward_exp,
    rewardMeso: r.reward_meso,
    rewardFame: r.reward_fame,
    sourcePath: r.source_path,
  };
}

export interface SkillRow extends Row {
  id: number;
  job_id: number;
  name: string | null;
  description: string | null;
  tooltip: string | null;
  max_level: number | null;
  master_level: number | null;
  element: string | null;
  required_weapon: string | null;
  icon_path: string | null;
  icon_data: Uint8Array | null;
  source_path: string;
}

export interface SkillLevelRow extends Row {
  skill_id: number;
  level: number;
  mp_cost: number | null;
  hp_cost: number | null;
  damage_percent: number | null;
  hits: number | null;
  targets: number | null;
  duration_seconds: number | null;
  cooldown_seconds: number | null;
  chance_percent: number | null;
  x: number | null;
  y: number | null;
  z: number | null;
  pad: number | null;
  mad: number | null;
  pdd: number | null;
  mdd: number | null;
  acc: number | null;
  eva: number | null;
  speed: number | null;
  jump: number | null;
  hp: number | null;
  mp: number | null;
  hp_percent: number | null;
  mp_percent: number | null;
  description: string | null;
  raw_json: string | null;
}

export interface JobRow extends Row {
  id: number;
  name: string;
  base_job_id: number;
}

export function rowToJob(r: JobRow): JobRecord {
  return { id: r.id, name: r.name, baseJobId: r.base_job_id };
}

export function rowToSkill(r: SkillRow): SkillRecord {
  return {
    id: r.id,
    jobId: r.job_id,
    name: r.name,
    description: r.description,
    tooltip: r.tooltip,
    maxLevel: r.max_level,
    masterLevel: r.master_level,
    element: r.element,
    requiredWeapon: r.required_weapon,
    iconPath: r.icon_path,
    iconData: r.icon_data,
    sourcePath: r.source_path,
  };
}

export function rowToSkillLevel(r: SkillLevelRow): SkillLevelRecord {
  return {
    skillId: r.skill_id,
    level: r.level,
    mpCost: r.mp_cost,
    hpCost: r.hp_cost,
    damagePercent: r.damage_percent,
    hits: r.hits,
    targets: r.targets,
    durationSeconds: r.duration_seconds,
    cooldownSeconds: r.cooldown_seconds,
    chancePercent: r.chance_percent,
    x: r.x,
    y: r.y,
    z: r.z,
    pad: r.pad,
    mad: r.mad,
    pdd: r.pdd,
    mdd: r.mdd,
    acc: r.acc,
    eva: r.eva,
    speed: r.speed,
    jump: r.jump,
    hp: r.hp,
    mp: r.mp,
    hpPercent: r.hp_percent,
    mpPercent: r.mp_percent,
    description: r.description,
    rawJson: r.raw_json,
  };
}

export function rowToEquip(r: EquipRow): EquipRecord {
  return {
    id: r.id,
    name: r.name,
    description: r.description,
    slot: r.slot,
    category: r.category,
    requiredLevel: r.required_level,
    requiredStr: r.required_str,
    requiredDex: r.required_dex,
    requiredInt: r.required_int,
    requiredLuk: r.required_luk,
    requiredJob: r.required_job,
    attack: r.attack,
    magicAttack: r.magic_attack,
    defense: r.defense,
    magicDefense: r.magic_defense,
    accuracy: r.accuracy,
    avoidability: r.avoidability,
    upgradeSlots: r.upgrade_slots,
    incStr: r.inc_str,
    incDex: r.inc_dex,
    incInt: r.inc_int,
    incLuk: r.inc_luk,
    incHp: r.inc_hp,
    incMp: r.inc_mp,
    incSpeed: r.inc_speed,
    incJump: r.inc_jump,
    elementBonusDefault: r.element_bonus_default,
    elementBonusFire: r.element_bonus_fire,
    elementBonusIce: r.element_bonus_ice,
    elementBonusLightning: r.element_bonus_lightning,
    elementBonusPoison: r.element_bonus_poison,
    cash: r.cash === 1,
    equipType: r.equip_type,
    tradeBlock: r.trade_block === 1,
    equipTradeBlock: r.equip_trade_block === 1,
    accountSharable: r.account_sharable === 1,
    only: r.only_one === 1,
    quest: r.quest_item === 1,
    timeLimited: r.time_limited === 1,
    expireOnLogout: r.expire_on_logout === 1,
    pickupBlock: r.pickup_block === 1,
    notSale: r.not_sale === 1,
    iconPath: r.icon_path,
    iconData: r.icon_data,
    sourcePath: r.source_path,
    stringPath: r.string_path,
    stringCategory: r.string_category,
  };
}
