/** A safety cap, not a feature: nobody plays this many, but an unbounded list
 *  would make the header switcher and every sync pass pay for a runaway import. */
export const MAX_CHARACTERS = 100;
export const MIN_CHARACTER_LEVEL = 1;
/** Generous on purpose; the game's real cap comes from the dataset, not from us. */
export const MAX_CHARACTER_LEVEL = 999;

export const CHARACTER_LIMIT_MESSAGE = `You can save up to ${MAX_CHARACTERS} characters. Delete one to add another.`;
