import { z } from 'zod';
import { NotFoundError } from '../errors';
import type { ToolDefinition } from '../types';
import { READ } from './annotations';
import { idSchema, listOptsBaseSchema } from './schemas';

export const mapsSearch: ToolDefinition<typeof listOptsBaseSchema, unknown> = {
  name: 'maps.search',
  category: 'Maps',
  description: 'Search and page through maps. Returns rows + total count.',
  inputSchema: listOptsBaseSchema,
  annotations: READ,
  execute: (input, ctx) => ctx.db.listMaps(input),
};

const mapsGetSchema = z.object({ id: idSchema });
export const mapsGet: ToolDefinition<typeof mapsGetSchema, unknown> = {
  name: 'maps.get',
  category: 'Maps',
  description: 'Fetch one map by id, including minimap metadata.',
  inputSchema: mapsGetSchema,
  annotations: READ,
  execute: async (input, ctx) => {
    const row = await ctx.db.getMap(input.id);
    if (!row) throw new NotFoundError(`Map ${input.id} not found`);
    return row;
  },
};

const mapsListMobsSchema = z.object({ id: idSchema });
export const mapsListMobs: ToolDefinition<typeof mapsListMobsSchema, unknown> = {
  name: 'maps.listMobs',
  category: 'Maps',
  description:
    'List mobs found on a given map, joined to mob names. `count` is the number of spawn points, or null when only the Monster Book lists the mob there.',
  inputSchema: mapsListMobsSchema,
  annotations: READ,
  execute: (input, ctx) => ctx.db.getMapMobs(input.id),
};

const mapsListNpcsSchema = z.object({ id: idSchema });
export const mapsListNpcs: ToolDefinition<typeof mapsListNpcsSchema, unknown> = {
  name: 'maps.listNpcs',
  category: 'Maps',
  description: 'List NPCs on a given map, joined to NPC names.',
  inputSchema: mapsListNpcsSchema,
  annotations: READ,
  execute: (input, ctx) => ctx.db.getMapNpcs(input.id),
};

const mapsListPortalsSchema = z.object({ id: idSchema });
export const mapsListPortals: ToolDefinition<typeof mapsListPortalsSchema, unknown> = {
  name: 'maps.listPortals',
  category: 'Maps',
  description: 'List portals on a given map, joined to target map names.',
  inputSchema: mapsListPortalsSchema,
  annotations: READ,
  execute: (input, ctx) => ctx.db.getMapPortals(input.id),
};

const mapsListPortalsIntoSchema = z.object({ id: idSchema });
export const mapsListPortalsInto: ToolDefinition<typeof mapsListPortalsIntoSchema, unknown> = {
  name: 'maps.listPortalsInto',
  category: 'Maps',
  description: 'List portals on other maps that lead into this map, joined to source map names.',
  inputSchema: mapsListPortalsIntoSchema,
  annotations: READ,
  execute: (input, ctx) => ctx.db.getMapPortalsInto(input.id),
};

const mapsListMobSpawnsSchema = z.object({ id: idSchema });
export const mapsListMobSpawns: ToolDefinition<typeof mapsListMobSpawnsSchema, unknown> = {
  name: 'maps.listMobSpawns',
  category: 'Maps',
  description: 'List per-position mob spawns on a given map.',
  inputSchema: mapsListMobSpawnsSchema,
  annotations: READ,
  execute: (input, ctx) => ctx.db.getMapMobSpawns(input.id),
};

export const mapTools = [
  mapsSearch,
  mapsGet,
  mapsListMobs,
  mapsListNpcs,
  mapsListPortals,
  mapsListPortalsInto,
  mapsListMobSpawns,
];
