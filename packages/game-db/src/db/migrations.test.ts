// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { MIGRATIONS } from './migrations';
import { Sqlite } from './sqlite';

describe('migrations', () => {
  it('give every migration its own name and number', () => {
    expect(new Set(MIGRATIONS.map((m) => m.name)).size).toBe(MIGRATIONS.length);
    expect(new Set(MIGRATIONS.map((m) => m.version)).size).toBe(MIGRATIONS.length);
  });

  it('run a migration hidden by one a branch numbered differently', async () => {
    const moved = MIGRATIONS.find((m) => m.name.startsWith('content rules: hidden entries'))!;
    const hidden = MIGRATIONS.find((m) => m.name === 'mob summon and revive relations')!;
    // What a preview build left: the migrations before 40, then its content-rules
    // migration recorded as 40, so this build's migration 40 never ran.
    const sql = new Sqlite({
      logTag: 'migrations-test',
      migrations: MIGRATIONS.filter((m) => m.version < hidden.version),
    });
    await sql.open();
    sql.exec(moved.sql);
    sql.exec('INSERT INTO _migrations (version, name, applied_at) VALUES (?, ?, 0)', [
      hidden.version,
      moved.name,
    ]);
    const bytes = sql.exportBytes();
    const reopened = new Sqlite({ logTag: 'migrations-test-2' });
    await reopened.open();
    await reopened.importBytes(bytes);
    expect(reopened.selectValue("SELECT 1 FROM sqlite_master WHERE name = 'mob_summons'")).toBe(1);
    expect(
      reopened.selectObjects<{ version: number; name: string }>(
        'SELECT version, name FROM _migrations WHERE version IN (?, ?) ORDER BY version',
        [hidden.version, moved.version],
      ),
    ).toEqual([
      { version: hidden.version, name: hidden.name },
      { version: moved.version, name: moved.name },
    ]);
  });
});
