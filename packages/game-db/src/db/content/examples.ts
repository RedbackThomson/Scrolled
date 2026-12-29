import type { ContentRule } from './rulesFile';

/**
 * Example rules offered in the admin app, all switched off. They only use
 * facts every dataset has, so none of them decides on its own what is valid.
 */
export function exampleRules(today = new Date().toISOString().slice(0, 10)): ContentRule[] {
  return [
    {
      id: 'example-placeholder-npc',
      name: 'Quests whose start NPC is a placeholder',
      enabled: false,
      action: 'hide',
      type: 'quest',
      match: 'all',
      conditions: [
        { field: 'npcPlaceholder', op: 'yes' },
        { field: 'npcOnMap', op: 'no' },
      ],
    },
    {
      id: 'example-non-latin-quests',
      name: 'Quests with names not in Latin letters',
      enabled: false,
      action: 'hide',
      type: 'quest',
      match: 'all',
      conditions: [{ field: 'name', op: 'nonLatin' }],
    },
    {
      id: 'example-ended-quests',
      name: 'Quests that ended in the past',
      enabled: false,
      action: 'hide',
      type: 'quest',
      match: 'all',
      conditions: [{ field: 'ends', op: 'before', value: today }],
    },
    {
      id: 'example-unnamed-maps',
      name: 'Unnamed maps nothing leads to',
      enabled: false,
      action: 'hide',
      type: 'map',
      match: 'all',
      conditions: [
        { field: 'named', op: 'no' },
        { field: 'mobs', op: 'eq', value: 0 },
        { field: 'npcs', op: 'eq', value: 0 },
        { field: 'worldMap', op: 'no' },
        { field: 'namedLinks', op: 'eq', value: 0 },
      ],
    },
    {
      id: 'example-mobs-no-map',
      name: 'Mobs that appear on no map',
      enabled: false,
      action: 'hide',
      type: 'mob',
      match: 'all',
      conditions: [{ field: 'maps', op: 'eq', value: 0 }],
    },
  ];
}
