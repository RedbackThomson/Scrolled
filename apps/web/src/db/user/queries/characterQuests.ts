import type { Sqlite } from '@scrolled/game-db/db/sqlite';
import { recordDelete, recordUpsert } from './sync';

export function listDoneQuestIds(db: Sqlite, characterId: number): number[] {
  return db
    .selectObjects<{
      quest_id: number;
    }>('SELECT quest_id FROM character_quests WHERE character_id = ? ORDER BY quest_id', [
      characterId,
    ])
    .map((r) => Number(r.quest_id));
}

/** Finished-quest count per character id, for the character cards. */
export function countDoneQuests(db: Sqlite): Record<number, number> {
  const out: Record<number, number> = {};
  for (const r of db.selectObjects<{ character_id: number; n: number }>(
    'SELECT character_id, COUNT(*) AS n FROM character_quests GROUP BY character_id',
  )) {
    out[Number(r.character_id)] = Number(r.n);
  }
  return out;
}

/** Mark quests finished; returns only the ones that weren't already, so Undo can reverse exactly those. */
export function markQuestsDone(
  db: Sqlite,
  characterId: number,
  questIds: readonly number[],
): number[] {
  const now = Date.now();
  const added: number[] = [];
  db.transaction(() => {
    for (const questId of new Set(questIds)) {
      const exists =
        db.selectValue('SELECT 1 FROM character_quests WHERE character_id = ? AND quest_id = ?', [
          characterId,
          questId,
        ]) != null;
      if (exists) continue;
      db.exec(
        `INSERT INTO character_quests (character_id, quest_id, done_at, updated_at)
         VALUES (?, ?, ?, ?)`,
        [characterId, questId, now, now],
      );
      recordUpsert(db, 'character_quest', 'character_id = ? AND quest_id = ?', [
        characterId,
        questId,
      ]);
      added.push(questId);
    }
  });
  return added;
}

export function unmarkQuests(db: Sqlite, characterId: number, questIds: readonly number[]): void {
  db.transaction(() => {
    for (const questId of new Set(questIds)) {
      const where = 'character_id = ? AND quest_id = ?';
      recordDelete(db, 'character_quest', where, [characterId, questId]);
      db.exec(`DELETE FROM character_quests WHERE ${where}`, [characterId, questId]);
    }
  });
}
