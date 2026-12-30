import { z } from 'zod';
import { CONTENT_TYPES } from './fields';

/**
 * A rules file holds one author's decisions about a dataset: single-entry
 * choices, rules, corrections and notes. It is complete by itself and shared
 * by hand, so every field is validated on the way in.
 */

export const RULES_FILE_FORMAT = 'scrolled-rules';
export const RULES_FILE_VERSION = 1;

const MAX_TEXT = 2000;
const MAX_ITEMS = 50_000;

const note = z.string().max(MAX_TEXT).optional();
const entityId = z.number().int().safe();
const contentType = z.enum(CONTENT_TYPES);

export const TEXT_OPS = [
  'contains',
  'notContains',
  'startsWith',
  'endsWith',
  'equals',
  'nonLatin',
  'latinOnly',
] as const;
export const NUMBER_OPS = ['gte', 'lte', 'eq', 'gt', 'lt'] as const;
export const DATE_OPS = ['before', 'after', 'set', 'unset'] as const;
export const BOOL_OPS = ['yes', 'no'] as const;
export const CONDITION_OPS = [...TEXT_OPS, ...NUMBER_OPS, ...DATE_OPS, ...BOOL_OPS] as const;
export type ConditionOp = (typeof CONDITION_OPS)[number];

export const conditionSchema = z
  .object({
    field: z.string().min(1).max(64),
    op: z.enum(CONDITION_OPS),
    value: z.union([z.string().max(MAX_TEXT), z.number()]).optional(),
  })
  .strict();
export type Condition = z.infer<typeof conditionSchema>;

/** One level of grouping only: "A and (B or C)". */
export const groupSchema = z
  .object({
    group: z.enum(['all', 'any']),
    conditions: z.array(conditionSchema).max(50),
  })
  .strict();
export type ConditionGroup = z.infer<typeof groupSchema>;

export const ruleSchema = z
  .object({
    id: z.string().min(1).max(64),
    name: z.string().max(200),
    enabled: z.boolean(),
    action: z.enum(['hide', 'keep']),
    type: contentType,
    match: z.enum(['all', 'any']),
    conditions: z.array(z.union([conditionSchema, groupSchema])).max(50),
    note,
    /** Matches the author has already looked at, so new ones can be flagged. */
    seen: z.array(entityId).max(MAX_ITEMS).optional(),
  })
  .strict();
export type ContentRule = z.infer<typeof ruleSchema>;

export const choiceSchema = z
  .object({
    type: contentType,
    id: entityId,
    name: z.string().max(500),
    decision: z.enum(['hide', 'keep']),
    note,
  })
  .strict();
export type EntryChoice = z.infer<typeof choiceSchema>;

// Earlier admin builds wrote a `type` beside id and name; dropping unknown keys
// keeps those files opening.
const entityRef = z.object({ id: entityId, name: z.string().max(500) }).strip();

export const LINK_KINDS = [
  'mobDrop',
  'mobMap',
  'npcMap',
  'questReward',
  'questItem',
  'questMob',
  'questPre',
] as const;
export type LinkKind = (typeof LINK_KINDS)[number];

export const valueCorrectionSchema = z
  .object({
    id: z.string().min(1).max(64),
    kind: z.literal('value'),
    type: contentType,
    entity: entityRef,
    field: z.string().min(1).max(64),
    from: z.union([z.string().max(MAX_TEXT), z.number(), z.null()]),
    to: z.union([z.string().max(MAX_TEXT), z.number(), z.null()]),
    note,
  })
  .strict();

export const linkCorrectionSchema = z
  .object({
    id: z.string().min(1).max(64),
    kind: z.literal('link'),
    link: z.enum(LINK_KINDS),
    op: z.enum(['add', 'remove']),
    /** The mob, NPC or quest the link belongs to. */
    from: entityRef,
    /** The item, map, mob or quest it points at. */
    to: entityRef,
    /** How many, for quest rewards, items to bring and mobs to kill. */
    amount: z.number().int().min(1).max(1_000_000_000).optional(),
    note,
  })
  .strict();

export const correctionSchema = z.discriminatedUnion('kind', [
  valueCorrectionSchema,
  linkCorrectionSchema,
]);
export type ValueCorrection = z.infer<typeof valueCorrectionSchema>;
export type LinkCorrection = z.infer<typeof linkCorrectionSchema>;
export type Correction = z.infer<typeof correctionSchema>;

const INT_MAX = 2_147_483_647;

/** What a shop asks for: mesos, or a number of some other item. */
export const priceSchema = z.union([
  z.object({ mesos: z.number().int().min(0).max(INT_MAX) }).strict(),
  z.object({ item: entityRef, amount: z.number().int().min(1).max(INT_MAX) }).strict(),
]);
export type Price = z.infer<typeof priceSchema>;

/** An NPC that sells an item; the game files hold no shops. */
export const shopItemSchema = z
  .object({
    id: z.string().min(1).max(64),
    npc: entityRef,
    item: entityRef,
    price: priceSchema.optional(),
    note,
  })
  .strict();
export type ShopItem = z.infer<typeof shopItemSchema>;

/** Percent chance, e.g. 2.5 for one in forty. */
const chance = z.number().min(0).max(100).optional();

/**
 * A place items come from that the game files don't describe, named by the
 * author, such as an event or a box. Reused by every item it gives.
 */
export const namedSourceSchema = z
  .object({
    id: z.string().min(1).max(64),
    name: z.string().trim().min(1).max(200),
    npc: entityRef.optional(),
    map: entityRef.optional(),
    chance,
    note,
    items: z.array(z.object({ item: entityRef, chance }).strict()).max(MAX_ITEMS),
  })
  .strict();
export type NamedSource = z.infer<typeof namedSourceSchema>;

export const rulesFileSchema = z
  .object({
    format: z.literal(RULES_FILE_FORMAT),
    version: z.literal(RULES_FILE_VERSION),
    name: z.string().max(200),
    owner: z.string().max(200).optional(),
    notes: note,
    reviewedAgainst: z
      .object({ dataset: z.string().max(200), revision: z.number().int().optional() })
      .strict()
      .optional(),
    choices: z.array(choiceSchema).max(MAX_ITEMS),
    rules: z.array(ruleSchema).max(500),
    corrections: z.array(correctionSchema).max(MAX_ITEMS),
    shops: z.array(shopItemSchema).max(MAX_ITEMS).optional(),
    sources: z.array(namedSourceSchema).max(2000).optional(),
  })
  .strict();
export type RulesFile = z.infer<typeof rulesFileSchema>;

export function emptyRulesFile(name = 'Untitled rules'): RulesFile {
  return {
    format: RULES_FILE_FORMAT,
    version: RULES_FILE_VERSION,
    name,
    choices: [],
    rules: [],
    corrections: [],
  };
}

export class RulesFileError extends Error {}

const MAX_FILE_BYTES = 20 * 1024 * 1024;

/** Parse and validate a rules file. Throws {@link RulesFileError} with a readable reason. */
export function parseRulesFile(input: string | unknown): RulesFile {
  let raw: unknown = input;
  if (typeof input === 'string') {
    if (input.length > MAX_FILE_BYTES) throw new RulesFileError('This rules file is too large.');
    try {
      raw = JSON.parse(input);
    } catch {
      throw new RulesFileError('This file isn’t a rules file: it isn’t valid JSON.');
    }
  }
  if (raw && typeof raw === 'object' && 'version' in raw) {
    const v = (raw as { version: unknown }).version;
    if (typeof v === 'number' && v > RULES_FILE_VERSION) {
      throw new RulesFileError('This rules file was made by a newer version of Scrolled.');
    }
  }
  const parsed = rulesFileSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const where = issue?.path.join('.') || 'file';
    throw new RulesFileError(
      `This rules file has a problem at ${where}: ${issue?.message ?? 'invalid'}.`,
    );
  }
  return parsed.data;
}

export function serializeRulesFile(file: RulesFile): string {
  return JSON.stringify(file, null, 2);
}

/** How each link correction reads where the site marks corrected details. */
export const LINK_LABELS: Record<LinkKind, string> = {
  mobDrop: 'drop list',
  mobMap: 'map list',
  npcMap: 'map list',
  questReward: 'rewards',
  questItem: 'items to bring',
  questMob: 'mobs to defeat',
  questPre: 'quests it needs',
};
