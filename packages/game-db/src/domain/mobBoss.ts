// Whether a mob plays like a boss. The game data's `boss` flag is only a hint:
// it is also set on mobs that fill a field and respawn like any other, which
// players train on. Behaviour decides instead. A flagged mob that respawns
// quickly on a map it spawns on is ordinary; one with no spawn point (bosses
// called up by scripts) or only long timers keeps the flag. The raw flag stays
// stored and shown unchanged. docs/training_suggestions.md has the data behind
// the cut-off.

/**
 * The longest respawn timer, in seconds, that still counts as an ordinary
 * field spawn. Flagged and unflagged spawn points split cleanly around it.
 */
export const FIELD_RESPAWN_MAX_SECONDS = 60;

export interface BossEvidence {
  /** The game data's `boss` flag. */
  flagged: boolean;
  /**
   * Shortest respawn timer among the mob's refilling spawn points on non-event
   * maps a player can walk to; null when it has none or the library predates
   * respawn timers.
   */
  respawnSeconds: number | null;
}

/** True when the mob should be treated as a boss: flagged, and not respawning like a field mob. */
export function actsAsBoss(e: BossEvidence): boolean {
  if (!e.flagged) return false;
  if (e.respawnSeconds === null) return true;
  return e.respawnSeconds > FIELD_RESPAWN_MAX_SECONDS;
}
