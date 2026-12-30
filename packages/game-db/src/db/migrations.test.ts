// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { MIGRATIONS } from './migrations';
import { Sqlite } from './sqlite';

describe('migrations', () => {
  it('give every migration its own name and number', () => {
    expect(new Set(MIGRATIONS.map((m) => m.name)).size).toBe(MIGRATIONS.length);
    expect(new Set(MIGRATIONS.map((m) => m.version)).size).toBe(MIGRATIONS.length);
  });
});

describe('importing', () => {
  it('runs imports started together one after another, the last one winning', async () => {
    const make = async (table: string) => {
      const s = new Sqlite({ logTag: `import-${table}` });
      await s.open();
      s.exec(`CREATE TABLE ${table} (id INTEGER)`);
      return s.exportBytes();
    };
    const [first, second] = [await make('first_import'), await make('second_import')];
    const sql = new Sqlite({ logTag: 'import-target' });
    await sql.open();
    await Promise.all([sql.importBytes(first), sql.importBytes(second)]);
    const has = (t: string) => sql.selectValue('SELECT 1 FROM sqlite_master WHERE name = ?', [t]);
    expect(has('second_import')).toBe(1);
    expect(has('first_import')).toBeNull();
    expect(sql.selectValue('SELECT COUNT(*) FROM _migrations')).toBeGreaterThan(0);
  });
});
