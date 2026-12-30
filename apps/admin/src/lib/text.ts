import {
  CONTENT_TYPE_DEFS,
  findField,
  needsValue,
  type Condition,
  type ConditionGroup,
  type ConditionOp,
  type ContentField,
  type ContentRule,
  type ContentType,
  type EntryDecision,
} from '@scrolled/game-db/db/content';

export const OP_LABELS: Record<ConditionOp, string> = {
  contains: 'contains',
  notContains: 'doesn’t contain',
  startsWith: 'starts with',
  endsWith: 'ends with',
  equals: 'is',
  nonLatin: 'has letters not in the Latin alphabet',
  latinOnly: 'uses Latin letters only',
  gte: 'is at least',
  lte: 'is at most',
  eq: 'is',
  gt: 'is more than',
  lt: 'is less than',
  before: 'is before',
  after: 'is after',
  set: 'is set',
  unset: 'is not set',
  yes: 'yes',
  no: 'no',
};

export function opLabel(field: ContentField, op: ConditionOp): string {
  if (field.kind === 'bool') return (op === 'yes' ? field.yes : field.no) ?? op;
  return OP_LABELS[op];
}

export function conditionText(type: ContentType, c: Condition): string {
  const f = findField(type, c.field);
  if (!f) return c.field;
  if (f.kind === 'bool') return opLabel(f, c.op);
  const op = OP_LABELS[c.op];
  if (!needsValue(c.op)) return `${f.label} ${op}`;
  const v = c.value ?? '…';
  return `${f.label} ${op} ${f.kind === 'text' ? `“${v}”` : v}`;
}

export function ruleText(r: Pick<ContentRule, 'type' | 'action' | 'match' | 'conditions'>): string {
  const many = CONTENT_TYPE_DEFS[r.type].many;
  const parts = r.conditions.map((c: Condition | ConditionGroup) =>
    'group' in c
      ? `(${c.group} of: ${c.conditions.map((x) => conditionText(r.type, x)).join('; ')})`
      : conditionText(r.type, c),
  );
  const lead = parts.length > 1 ? (r.match === 'all' ? 'all of: ' : 'any of: ') : '';
  return `${r.action === 'hide' ? 'Hide' : 'Keep'} ${many} where ${lead}${parts.join('; ') || '…'}`;
}

/** One sentence for "why is this hidden / visible?". */
export function whyText(
  type: ContentType,
  d: EntryDecision,
  ruleName: (id: string) => string,
): string {
  const one = CONTENT_TYPE_DEFS[type].one;
  const rn = (id: string) => `the rule “${ruleName(id)}”`;
  switch (d.by) {
    case 'choice':
      return `${d.hidden ? 'Hidden' : 'Visible'} because you chose to ${d.hidden ? 'hide' : 'keep'} this ${one}.${d.overrides.length ? ` That overrides ${rn(d.overrides[0]!)}.` : ''}`;
    case 'keepRule':
      return `Visible because ${rn(d.rules[0]!)} keeps it${d.overridden.length ? `, and Keep rules beat ${rn(d.overridden[0]!)}` : ''}.`;
    case 'hideRule':
      return `Hidden by ${rn(d.rules[0]!)}${d.rules.length > 1 ? ` and ${d.rules.length - 1} other rule${d.rules.length > 2 ? 's' : ''}` : ''}.`;
    default:
      return 'Visible. Nothing hides it.';
  }
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString()} ${n === 1 ? one : many}`;
}

export function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
