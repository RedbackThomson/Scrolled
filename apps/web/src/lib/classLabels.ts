import { ANY_CLASS } from '@scrolled/game-db/domain/equipJobs';

/** Label for a value of the equips Class filter. */
export function equipClassLabel(value: string): string {
  return value === ANY_CLASS ? 'Any class' : value;
}
