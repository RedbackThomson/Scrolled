// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import { Sqlite } from '../sqlite';
import { applyRulesFile, ContentWorkbench, emptyRulesFile, type RulesFile } from './index';

async function makeDb() {
  const sql = new Sqlite({ logTag: 'workbench-test' });
  await sql.open();
  const x = (q: string) => sql.exec(q);
  x(
    `INSERT INTO npcs (id, name, source_path, placeholder_name) VALUES (1, 'Tae Gong', 's', 0), (2, 'NPC 2', 's', 1)`,
  );
  x(`INSERT INTO maps (id, name, source_path) VALUES (100, 'Ferry', 's'), (300, 'Altar', 's')`);
  x(`INSERT INTO map_npcs (map_id, npc_id, x, y) VALUES (100, 1, 0, 0)`);
  x(`INSERT INTO quests (id, name, start_npc_id, required_level, source_path) VALUES
      (10, 'Tae Gong''s Love For His Wife', 1, 35, 's'), (11, '태공의 아내사랑', 1, 35, 's'),
      (12, 'Lost Quest', 2, 30, 's'), (13, '호랑이 사냥', 1, 55, 's')`);
  x(
    `INSERT INTO quest_requirements (quest_id, kind, target_id, amount) VALUES (10, 'questPre', 11, 2)`,
  );
  x(`INSERT INTO mobs (id, name, level, hp, exp, is_boss, source_path) VALUES
      (500, 'Snail', 1, 8, 3, 0, 's'), (501, 'Zakum''s Arm 1', 140, 1, 1, 1, 's'), (502, 'Test Dummy', 1, 1, 0, 0, 's')`);
  x(`INSERT INTO map_mobs (map_id, mob_id, count) VALUES (100, 500, 4)`);
  x(
    `INSERT INTO items (id, name, category, source_path) VALUES (4031, 'Old Fox''s Tail', 'Etc', 's')`,
  );
  return sql;
}

const draft: RulesFile = {
  ...emptyRulesFile(),
  choices: [
    { type: 'mob', id: 502, name: 'Test Dummy', decision: 'hide' },
    { type: 'quest', id: 11, name: '태공의 아내사랑', decision: 'keep' },
  ],
  rules: [
    {
      id: 'nl',
      name: 'Quests with names not in Latin letters',
      enabled: true,
      action: 'hide',
      type: 'quest',
      match: 'all',
      conditions: [{ field: 'name', op: 'nonLatin' }],
    },
    {
      id: 'nomap',
      name: 'Mobs on no map',
      enabled: true,
      action: 'hide',
      type: 'mob',
      match: 'all',
      conditions: [{ field: 'maps', op: 'eq', value: 0 }],
    },
  ],
  corrections: [
    {
      id: 'arm',
      kind: 'link',
      link: 'mobMap',
      op: 'add',
      from: { id: 501, name: "Zakum's Arm 1" },
      to: { id: 300, name: 'Altar' },
    },
  ],
};

describe('content workbench', () => {
  let sql: Sqlite;
  let wb: ContentWorkbench;
  beforeEach(async () => {
    sql = await makeDb();
    wb = new ContentWorkbench(sql);
  });

  it('agrees with what the website applies', async () => {
    wb.setDraft(draft);
    const admin = sql.selectObjects<{ kind: string; id: number }>(
      'SELECT kind, id FROM content_hidden ORDER BY kind, id',
    );
    const site = await makeDb();
    applyRulesFile(site, draft);
    expect(site.selectObjects('SELECT kind, id FROM content_hidden ORDER BY kind, id')).toEqual(
      admin,
    );
    expect(admin).toEqual([
      { kind: 'mob', id: 502 },
      { kind: 'quest', id: 13 },
    ]);
  });

  it('explains each decision', () => {
    wb.setDraft(draft);
    expect(wb.decision('quest', 11)).toEqual({ by: 'choice', hidden: false, overrides: ['nl'] });
    expect(wb.decision('quest', 13)).toEqual({ by: 'hideRule', hidden: true, rules: ['nl'] });
    expect(wb.decision('mob', 501)).toEqual({ by: null, hidden: false });
  });

  it('browses with search, conditions and status', () => {
    wb.setDraft(draft);
    expect(wb.browse({ type: 'mob', search: 'dummy' }).rows.map((r) => r.id)).toEqual([502]);
    expect(wb.browse({ type: 'quest', status: 'hidden' }).rows.map((r) => r.id)).toEqual([13]);
    expect(
      wb.browse({ type: 'quest', conditions: [{ field: 'level', op: 'gte', value: 35 }] }).total,
    ).toBe(3);
  });

  it('sorts quests other quests need first in the rule view', () => {
    wb.setDraft(draft);
    const view = wb.ruleView(draft.rules[0]!);
    expect(view.count).toBe(2);
    expect(view.rows[0]).toMatchObject({ id: 11, neededByOutside: 1 });
  });

  it('cautions on absence and names matching bosses', () => {
    wb.setDraft({ ...draft, corrections: [] });
    const view = wb.ruleView(draft.rules[1]!);
    expect(view.absence).toBe(true);
    expect(view.bosses.names).toEqual(["Zakum's Arm 1"]);
  });

  it('reports what saving changes', () => {
    const cmp = wb.compare(emptyRulesFile(), draft);
    const mob = cmp.changes.find((c) => c.type === 'mob')!;
    expect(mob.newlyHidden.count).toBe(1);
    expect(cmp.dependents).toEqual([]);
  });

  it('flags visible quests that need a hidden quest', () => {
    wb.setDraft({ ...draft, choices: [] });
    expect(wb.dependentsOfHidden().map((d) => d.id)).toEqual([10]);
    expect(wb.browse({ type: 'quest', search: 'Love' }).rows[0]!.needsHidden).toBe(true);
  });

  it('checks pasted drops before anything is added', () => {
    const rows = wb.resolveRows(
      'drops',
      "Snail\tOld Fox's Tail\n502, 4031\nNobody\tOld Fox's Tail\nSnail\tNothing Like It\n\njunk",
    );
    expect(rows.map((r) => r.status)).toEqual([
      'ready',
      'ready',
      'notFound',
      'notFound',
      'unreadable',
    ]);
    expect(rows[2]!.problem).toMatch(/No mob named “Nobody”/);
  });

  it('reads pasted shop and source rows with prices and chances', () => {
    const shop = wb.resolveRows(
      'shop',
      "1\tOld Fox's Tail\t1,200 mesos\n1\tOld Fox's Tail\t3 x Old Fox's Tail\n1\tOld Fox's Tail\tcheap",
    );
    expect(shop.map((r) => r.status)).toEqual(['ready', 'ready', 'notFound']);
    expect(shop[0]!.price).toEqual({ mesos: 1200 });
    expect(shop[1]!.price).toMatchObject({ amount: 3, item: { id: 4031 } });
    const src = wb.resolveRows('source', "Old Fox's Tail\t2.5%\nOld Fox's Tail\t300");
    expect(src.map((r) => [r.status, r.chance])).toEqual([
      ['ready', 2.5],
      ['notFound', undefined],
    ]);
  });
});
