// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { extractQuests, parseQuestDate } from './extractQuests';
import type { GameDataSource, WzNodeInfo, WzNodeTree } from '../parser';

/** Depth-2 `<image>/<id>/<field>` tree built from flat leaves, for the string index. */
function synthImageTree(nodes: Record<string, WzNodeInfo>, path: string): WzNodeTree | null {
  const prefix = `${path}/`;
  const byId = new Map<string, WzNodeTree[]>();
  for (const [key, info] of Object.entries(nodes)) {
    if (!key.startsWith(prefix)) continue;
    const rest = key.slice(prefix.length).split('/');
    if (rest.length !== 2) continue;
    const [id, field] = rest;
    const leaves = byId.get(id!) ?? [];
    leaves.push({ ...info, name: field!, fullPath: key, children: [] });
    byId.set(id!, leaves);
  }
  if (byId.size === 0) return null;
  return {
    name: path.split('/').pop()!,
    fullPath: path,
    kind: 'image',
    hasChildren: true,
    children: [...byId.entries()].map(([id, leaves]) => ({
      name: id,
      fullPath: `${path}/${id}`,
      kind: 'property',
      propertyKind: 'sub',
      hasChildren: true,
      children: leaves,
    })),
  };
}

function leaf(fullPath: string, scalar: string | number): WzNodeInfo {
  return {
    name: fullPath.split('/').pop()!,
    fullPath,
    kind: 'property',
    propertyKind: typeof scalar === 'number' ? 'int' : 'string',
    hasChildren: false,
    scalar,
  };
}

function dir(fullPath: string): WzNodeInfo {
  return {
    name: fullPath.split('/').pop()!,
    fullPath,
    kind: 'property',
    propertyKind: 'sub',
    hasChildren: true,
  };
}

/** A source holding the given leaves and directories; children are derived from paths. */
function makeSource(entries: WzNodeInfo[]): GameDataSource {
  const nodes: Record<string, WzNodeInfo> = {};
  const children: Record<string, WzNodeInfo[]> = {};
  for (const e of entries) {
    nodes[e.fullPath] = e;
    const parent = e.fullPath.slice(0, e.fullPath.lastIndexOf('/'));
    (children[parent] ??= []).push(e);
  }
  return {
    init: async () => {},
    load: async () => ({ loaded: [], errors: [] }),
    listFiles: async () => [],
    listChildren: async (path) => children[path] ?? [],
    getNode: async (path) => nodes[path] ?? null,
    getIconPng: async () => null,
    getIconRgba: async () => null,
    readImageTree: async (path) => synthImageTree(nodes, path),
    diagnose: async () => ({ log: [], aesSmokeTest: { ok: true }, loadedFiles: [] }),
    dispose: async () => {},
  };
}

function quest(id: number, name: string, start: WzNodeInfo[] = []): WzNodeInfo[] {
  const base = `Quest.wz/Check.img/${id}`;
  return [
    dir(base),
    dir(`${base}/0`),
    leaf(`Quest.wz/QuestInfo.img/${id}/name`, name),
    ...start.map((e) => ({ ...e, fullPath: `${base}/0/${e.fullPath}` })),
  ];
}

describe('extractQuests', () => {
  it('keeps every job in the start job list', async () => {
    const source = makeSource([
      ...quest(1000, 'Branch quest', [dir('job'), leaf('job/0', 410), leaf('job/1', 411)]),
      ...quest(1001, 'Anyone', []),
    ]);
    const { quests, requirements } = await extractQuests(source);
    const byId = new Map(quests.map((q) => [q.id, q]));
    expect(byId.get(1000)?.requiredJobs).toEqual([410, 411]);
    expect(byId.get(1001)?.requiredJobs).toBeNull();
    expect(requirements.some((r) => (r.kind as string) === 'job')).toBe(false);
  });

  it('reads a bare job scalar as a single job and ignores duplicates and junk', async () => {
    const source = makeSource([
      ...quest(1002, 'Scalar job', [leaf('job', 0)]),
      ...quest(1003, 'Messy list', [
        dir('job'),
        leaf('job/0', '100'),
        leaf('job/1', 100),
        leaf('job/2', 'n/a'),
      ]),
    ]);
    const { quests } = await extractQuests(source);
    const byId = new Map(quests.map((q) => [q.id, q]));
    expect(byId.get(1002)?.requiredJobs).toEqual([0]);
    expect(byId.get(1003)?.requiredJobs).toEqual([100]);
  });

  it('turns the interval in minutes into a repeat wait in seconds, including zero', async () => {
    const source = makeSource([
      ...quest(2000, 'Daily', [leaf('interval', 1440)]),
      ...quest(2001, 'Redo any time', [leaf('interval', 0)]),
      ...quest(2002, 'Once', []),
      ...quest(2003, 'Old dump', []),
      leaf('Quest.wz/QuestInfo.img/2003/repeatWait', 600),
    ]);
    const { quests } = await extractQuests(source);
    const wait = new Map(quests.map((q) => [q.id, q.repeatWait]));
    expect(wait.get(2000)).toBe(86400);
    expect(wait.get(2001)).toBe(0);
    expect(wait.get(2002)).toBeNull();
    expect(wait.get(2003)).toBe(600);
  });

  it('stores the availability window and maximum level without filtering', async () => {
    const source = makeSource([
      ...quest(3000, 'Event', [
        leaf('start', '2007010100'),
        leaf('end', '200901010030'),
        leaf('lvmin', 10),
        leaf('lvmax', 30),
      ]),
      ...quest(3001, 'Plain', [leaf('end', 'whenever')]),
    ]);
    const { quests } = await extractQuests(source);
    const byId = new Map(quests.map((q) => [q.id, q]));
    expect(byId.get(3000)).toMatchObject({
      requiredLevel: 10,
      maxLevel: 30,
      availableFrom: '2007-01-01T00:00',
      availableUntil: '2009-01-01T00:30',
    });
    expect(byId.get(3001)).toMatchObject({
      maxLevel: null,
      availableFrom: null,
      availableUntil: null,
    });
  });
});

describe('parseQuestDate', () => {
  it.each([
    ['2009010100', '2009-01-01T00:00'],
    ['200901011545', '2009-01-01T15:45'],
    [2007061800, '2007-06-18T00:00'],
    ['20090101', null],
    ['', null],
    [null, null],
    [undefined, null],
  ])('parses %s', (input, expected) => {
    expect(parseQuestDate(input)).toBe(expected);
  });
});
