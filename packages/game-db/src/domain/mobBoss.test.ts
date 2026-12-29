import { describe, expect, it } from 'vitest';
import { actsAsBoss, FIELD_RESPAWN_MAX_SECONDS } from './mobBoss';

describe('actsAsBoss', () => {
  it('never treats an unflagged mob as a boss', () => {
    expect(actsAsBoss({ flagged: false, respawnSeconds: null })).toBe(false);
  });

  it('treats a flagged mob that respawns like a field mob as ordinary', () => {
    expect(actsAsBoss({ flagged: true, respawnSeconds: 0 })).toBe(false);
    expect(actsAsBoss({ flagged: true, respawnSeconds: FIELD_RESPAWN_MAX_SECONDS })).toBe(false);
  });

  it('keeps the flag for long timers and for mobs with no respawn data', () => {
    expect(actsAsBoss({ flagged: true, respawnSeconds: FIELD_RESPAWN_MAX_SECONDS + 1 })).toBe(true);
    expect(actsAsBoss({ flagged: true, respawnSeconds: null })).toBe(true);
  });
});
