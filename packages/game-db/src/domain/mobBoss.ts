// Whether a mob plays like a boss. The game data's `boss` flag is only a hint:
// it is also set on mobs that fill a field and respawn like any other, which
// players train on. A flagged mob is treated as ordinary when, on some
// non-event map a player can walk to, at least FIELD_GROUP_MIN of it spawn and
// they refill within FIELD_RESPAWN_MAX_SECONDS. Otherwise the flag stands,
// including for bosses that scripts call up and libraries without respawn data.
// The raw flag stays stored. docs/training_suggestions.md has the data behind
// both numbers.

/** The longest respawn timer, in seconds, that still counts as an ordinary field spawn. */
export const FIELD_RESPAWN_MAX_SECONDS = 60;

/**
 * Fewest spawn points of the mob on one map. Field mobs come in groups; a lone
 * or paired flagged spawn is more likely a boss placed in a public map.
 */
export const FIELD_GROUP_MIN = 3;
