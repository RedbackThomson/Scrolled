import type { ChoiceOption } from '@scrolled/design';
import type { EditField } from '@scrolled/game-db/db/content';
import {
  ALL_EQUIP_CLASSES,
  BEGINNER_EQUIP_REQ_JOB,
  EQUIP_REQ_JOB_BIT,
  parseEquipReqJob,
  type EquipClass,
} from '@scrolled/game-db/domain/equipJobs';
import { labelForEquipSlot, labelForEquipType } from '@scrolled/game-db/domain/equipTypes';
import { JOB_NAMES_FALLBACK, firstJobOf } from '@scrolled/game-db/domain/jobs';
import {
  ELEMENT_CODE_BY_NAME,
  ELEMENT_ORDER,
  LEVEL_BY_STATUS,
  parseMobElements,
  type ElementName,
  type ElementStatus,
} from '@scrolled/game-db/domain/mobElements';

export type Value = string | number | null;

/** Whether a value counts as unset, which reads as "None" rather than zero. */
export function isEmpty(v: Value): boolean {
  return v == null || v === '';
}

export function cap(s: string): string {
  return s ? s[0]!.toUpperCase() + s.slice(1) : s;
}

export function choiceLabel(field: Pick<EditField, 'id'>, v: string): string {
  if (field.id === 'slot') return labelForEquipSlot(v);
  if (field.id === 'weaponType') return labelForEquipType(v);
  return v;
}

export function parseJobs(v: Value): number[] {
  if (typeof v !== 'string') return [];
  try {
    const list: unknown = JSON.parse(v);
    return Array.isArray(list) ? list.filter((j): j is number => Number.isInteger(j)) : [];
  } catch {
    return [];
  }
}

/** An empty list means any job, which the game files store as no list at all. */
export function jobsValue(ids: number[]): Value {
  return ids.length ? JSON.stringify([...ids].sort((a, b) => a - b)) : null;
}

export const JOB_OPTIONS: ChoiceOption[] = Object.entries(JOB_NAMES_FALLBACK)
  .filter(([id]) => Number(id) > 0)
  .map(([id, name]) => ({
    value: id,
    label: name,
    group: JOB_NAMES_FALLBACK[firstJobOf(Number(id))],
  }));

export const CLASS_OPTIONS: ChoiceOption[] = ALL_EQUIP_CLASSES.map((c) => ({ value: c, label: c }));

export function classesOf(v: Value): EquipClass[] {
  if (v == null || v === 0) return [];
  return parseEquipReqJob(Number(v));
}

/** Beginner-only can't share the field with other classes, so picking it alone wins. */
export function classValue(classes: string[]): number {
  if (classes.length === 0) return 0;
  if (classes.length === 1 && classes[0] === 'Beginner') return BEGINNER_EQUIP_REQ_JOB;
  return classes.reduce(
    (mask, c) => mask | (EQUIP_REQ_JOB_BIT[c as Exclude<EquipClass, 'Beginner'>] ?? 0),
    0,
  );
}

export const ELEMENT_STATUSES: { value: ElementStatus; label: string }[] = [
  { value: 'neutral', label: 'Normal' },
  { value: 'weak', label: 'Weak' },
  { value: 'resistant', label: 'Resists' },
  { value: 'immune', label: 'Immune' },
];

export function elementsOf(v: Value): Record<ElementName, ElementStatus> {
  return parseMobElements(typeof v === 'string' ? v : null);
}

export function elementsValue(map: Record<ElementName, ElementStatus>): Value {
  const out = ELEMENT_ORDER.flatMap((name) => {
    const s = map[name];
    return s === 'neutral'
      ? []
      : [`${ELEMENT_CODE_BY_NAME[name.toLowerCase()]}${LEVEL_BY_STATUS[s]}`];
  }).join('');
  return out || null;
}

/** A stored value as the panel reads it. */
export function showValue(field: EditField, v: Value, display?: string): string {
  if (isEmpty(v)) {
    if (field.kind === 'jobs') return 'Any job';
    if (field.kind === 'equipJobs') return 'Any class';
    if (field.kind === 'elements') return 'Normal against every element';
    return 'None';
  }
  switch (field.kind) {
    case 'bool':
      return Number(v) ? 'Yes' : 'No';
    case 'int':
    case 'decimal':
      return Number(v).toLocaleString();
    case 'date':
      return String(v).slice(0, 10);
    case 'choice':
      return choiceLabel(field, String(v));
    case 'ref':
      return display ?? `Missing entry ${v}`;
    case 'jobs': {
      const ids = parseJobs(v);
      return ids.length
        ? ids.map((id) => JOB_NAMES_FALLBACK[id] ?? `Job ${id}`).join(', ')
        : 'Any job';
    }
    case 'equipJobs': {
      const classes = classesOf(v);
      return classes.length === 0 || classes.length === ALL_EQUIP_CLASSES.length - 1
        ? 'Any class'
        : classes.join(', ');
    }
    case 'elements': {
      const map = elementsOf(v);
      const phrase = { weak: 'Weak to', resistant: 'Resists', immune: 'Immune to' } as const;
      const parts = (['weak', 'resistant', 'immune'] as const).flatMap((s) => {
        const names = ELEMENT_ORDER.filter((n) => map[n] === s);
        return names.length ? [`${phrase[s]} ${names.join(', ').toLowerCase()}`] : [];
      });
      return parts.join('; ') || 'Normal against every element';
    }
    default:
      return String(v);
  }
}
