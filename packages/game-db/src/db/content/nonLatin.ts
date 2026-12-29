/** Registered on every connection: 1 when a letter outside Latin script appears. */
export const NON_LATIN_FN = 'scrolled_non_latin';

const NON_LATIN = /(?=\p{L})\P{Script=Latin}/u;

export function hasNonLatinLetter(value: unknown): number {
  return typeof value === 'string' && NON_LATIN.test(value) ? 1 : 0;
}
