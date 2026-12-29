import {
  findField,
  opsForField,
  type Condition,
  type ContentType,
} from '@scrolled/game-db/db/content';

export function newCondition(type: ContentType, fieldId: string): Condition {
  const f = findField(type, fieldId)!;
  const op = opsForField(f)[f.kind === 'bool' ? 1 : 0]!;
  return { field: fieldId, op };
}
