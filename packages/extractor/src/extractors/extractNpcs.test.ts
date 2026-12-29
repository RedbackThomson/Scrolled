// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { extractNpcs } from './extractNpcs';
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

function npcImage(id: string): WzNodeInfo {
  return { name: `${id}.img`, fullPath: `Npc.wz/${id}.img`, kind: 'image', hasChildren: true };
}

describe('extractNpcs', () => {
  it('keeps NPCs without a localized name under a flagged fallback name', async () => {
    const source = makeSource([
      npcImage('1012000'),
      npcImage('1300002'),
      dir('String.wz/Npc.img'),
      leaf('String.wz/Npc.img/1012000/name', 'Cody'),
    ]);
    const { npcs, skipped } = await extractNpcs(source);
    const byId = new Map(npcs.map((n) => [n.id, n]));
    expect(byId.get(1012000)).toMatchObject({ name: 'Cody', placeholderName: false });
    expect(byId.get(1300002)).toMatchObject({ name: 'NPC 1300002', placeholderName: true });
    expect(skipped).toEqual([]);
  });
});
