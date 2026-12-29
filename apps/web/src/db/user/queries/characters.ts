import type { Sqlite, Row } from '@scrolled/game-db/db/sqlite';
import type {
  CharacterRecord,
  CharacterStats,
  CreateCharacterInput,
  UpdateCharacterPatch,
} from '../types';
import {
  CHARACTER_LIMIT_MESSAGE,
  MAX_CHARACTERS,
  MAX_CHARACTER_LEVEL,
  MIN_CHARACTER_LEVEL,
} from '../characterLimits';
import { recordDelete, recordUpsert } from './sync';

export class CharacterLimitError extends Error {
  constructor() {
    super(CHARACTER_LIMIT_MESSAGE);
    this.name = 'CharacterLimitError';
  }
}

const COLUMNS = `id, uuid, name, job_id, level, stat_str, stat_dex, stat_int, stat_luk,
                 color, last_used_at, created_at, updated_at`;

function nullableNumber(v: unknown): number | null {
  return v == null ? null : Number(v);
}

function rowToCharacter(row: Row): CharacterRecord {
  return {
    id: Number(row.id),
    key: String(row.uuid),
    name: String(row.name),
    jobId: nullableNumber(row.job_id),
    level: Number(row.level),
    stats: {
      str: nullableNumber(row.stat_str),
      dex: nullableNumber(row.stat_dex),
      int: nullableNumber(row.stat_int),
      luk: nullableNumber(row.stat_luk),
    },
    color: row.color == null ? null : String(row.color),
    lastUsedAt: Number(row.last_used_at),
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
  };
}

function clampLevel(level: number): number {
  if (!Number.isFinite(level)) return MIN_CHARACTER_LEVEL;
  return Math.min(MAX_CHARACTER_LEVEL, Math.max(MIN_CHARACTER_LEVEL, Math.round(level)));
}

function cleanStat(v: number | null | undefined): number | null {
  if (v == null || !Number.isFinite(v) || v < 0) return null;
  return Math.round(v);
}

function requireName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Character name is required');
  return trimmed;
}

/** Most recently used first, so the switcher leads with who you play. */
export function listCharacters(db: Sqlite): CharacterRecord[] {
  return db
    .selectObjects<Row>(
      `SELECT ${COLUMNS} FROM characters
       ORDER BY last_used_at DESC, created_at DESC, name COLLATE NOCASE ASC`,
    )
    .map(rowToCharacter);
}

export function getCharacter(db: Sqlite, id: number): CharacterRecord | null {
  const row = db.selectObject<Row>(`SELECT ${COLUMNS} FROM characters WHERE id = ?`, [id]);
  return row ? rowToCharacter(row) : null;
}

function mustGet(db: Sqlite, id: number): CharacterRecord {
  const c = getCharacter(db, id);
  if (!c) throw new Error(`Character ${id} not found`);
  return c;
}

/** New characters become the active one, as the player just told us who they are. */
export function createCharacter(db: Sqlite, input: CreateCharacterInput): CharacterRecord {
  const name = requireName(input.name);
  const now = Date.now();
  const id = db.transaction(() => {
    const count = db.selectValue<number>('SELECT COUNT(*) FROM characters') ?? 0;
    if (count >= MAX_CHARACTERS) throw new CharacterLimitError();
    db.exec(
      `INSERT INTO characters
         (name, job_id, level, stat_str, stat_dex, stat_int, stat_luk, color,
          last_used_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        name,
        input.jobId ?? null,
        clampLevel(input.level),
        cleanStat(input.stats?.str),
        cleanStat(input.stats?.dex),
        cleanStat(input.stats?.int),
        cleanStat(input.stats?.luk),
        input.color ?? null,
        now,
        now,
        now,
      ],
    );
    const newId = db.selectValue<number>('SELECT last_insert_rowid()') ?? 0;
    recordUpsert(db, 'character', 'id = ?', [newId]);
    return newId;
  });
  return mustGet(db, id);
}

const STAT_COLUMN: Record<keyof CharacterStats, string> = {
  str: 'stat_str',
  dex: 'stat_dex',
  int: 'stat_int',
  luk: 'stat_luk',
};

export function updateCharacter(
  db: Sqlite,
  id: number,
  patch: UpdateCharacterPatch,
): CharacterRecord {
  const sets: string[] = [];
  const params: (string | number | null)[] = [];
  if (patch.name !== undefined) {
    sets.push('name = ?');
    params.push(requireName(patch.name));
  }
  if (patch.jobId !== undefined) {
    sets.push('job_id = ?');
    params.push(patch.jobId);
  }
  if (patch.level !== undefined) {
    sets.push('level = ?');
    params.push(clampLevel(patch.level));
  }
  if (patch.stats) {
    for (const [stat, column] of Object.entries(STAT_COLUMN) as [keyof CharacterStats, string][]) {
      if (!(stat in patch.stats)) continue;
      sets.push(`${column} = ?`);
      params.push(cleanStat(patch.stats[stat]));
    }
  }
  if (patch.color !== undefined) {
    sets.push('color = ?');
    params.push(patch.color);
  }
  if (sets.length === 0) return mustGet(db, id);
  sets.push('updated_at = ?');
  params.push(Date.now(), id);
  db.transaction(() => {
    db.exec(`UPDATE characters SET ${sets.join(', ')} WHERE id = ?`, params);
    recordUpsert(db, 'character', 'id = ?', [id]);
  });
  return mustGet(db, id);
}

/** Make a character the active one by marking it the most recently used. */
export function touchCharacter(db: Sqlite, id: number): CharacterRecord {
  db.transaction(() => {
    db.exec('UPDATE characters SET last_used_at = ? WHERE id = ?', [Date.now(), id]);
    recordUpsert(db, 'character', 'id = ?', [id]);
  });
  return mustGet(db, id);
}

export function deleteCharacter(db: Sqlite, id: number): void {
  db.transaction(() => {
    // The cascade below bypasses the outbox, so queue each tick's tombstone
    // first or other devices would keep them.
    const ticks = db.selectObjects<{ quest_id: number }>(
      'SELECT quest_id FROM character_quests WHERE character_id = ?',
      [id],
    );
    for (const t of ticks) {
      recordDelete(db, 'character_quest', 'character_id = ? AND quest_id = ?', [id, t.quest_id]);
    }
    recordDelete(db, 'character', 'id = ?', [id]);
    db.exec('DELETE FROM characters WHERE id = ?', [id]);
  });
}
