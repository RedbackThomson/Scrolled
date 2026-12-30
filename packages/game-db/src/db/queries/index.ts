// Public query surface for the game-data SQLite file.
//
// `DbApi` is a thin facade over the per-entity modules (items, equips, mobs,
// npcs, maps, quests) plus the cross-cutting search/datasets/meta modules. It
// owns the Sqlite handle and lifecycle; each method delegates to a free
// function so the comlink passthrough in `workers/dbWorker.ts` stays a stable,
// uniform surface.

import type { ClassWeaponFacts } from '../../domain/classWeapons';
import type {
  QuestSuggestionInput,
  QuestSuggestions,
  QuestStartBlocker,
  StartableQuestInput,
  TrainingSuggestionInput,
  TrainingSuggestions,
  WorldMapArea,
} from '../types';
import * as suggestions from './suggestions';
import * as sources from './sources';
import {
  applyRulesFile,
  getAuthorEdits,
  getHiddenReason,
  parseRulesFile,
  ruleMatches,
  setHiddenViews,
  storedRulesFileJson,
  type ApplyReport,
  type ContentRule,
  type HiddenKind,
} from '../content';
import type { Sqlite } from '../sqlite';
import type {
  ChairRecord,
  ColumnFilter,
  FilterContext,
  ColumnHistogram,
  FacetSource,
  ConsumableSpecRecord,
  DatasetFileRef,
  DatasetRecord,
  DbStatus,
  EntityKind,
  EntitySummary,
  ExtractorResultRecord,
  EquipRecord,
  ItemListRow,
  ItemRecord,
  JobRecord,
  LevelBandCount,
  ListOptsBase,
  MapMarkRecord,
  MapMobRecord,
  MapMobSpawnRecord,
  MapMobSpawnWithName,
  MapMobWithName,
  MapNpcRecord,
  MapNpcWithName,
  InboundMapPortal,
  MapPortalRecord,
  MapPortalWithName,
  MapRecord,
  MobBookMapRecord,
  MobDropRecord,
  MobDropWithName,
  MobMapAppearance,
  MobComparison,
  MobComparisonMetric,
  MobRecord,
  MobView,
  MobSpawnSource,
  MobSpawnTarget,
  MobSummonRecord,
  MobSummonSource,
  GrindScore,
  MapMobGrindRecord,
  NpcRecord,
  GameDatabase,
  InstalledDatasetRecord,
  PageResult,
  QuestChainDetail,
  QuestChainListRow,
  QuestChainRecord,
  QuestRecord,
  QuestRequirementRecord,
  QuestRequirementWithName,
  QuestRewardRecord,
  QuestRewardWithName,
  QuestSummary,
  SearchEntry,
  SkillLevelRecord,
  SkillPrerequisiteRecord,
  SkillPrerequisiteWithName,
  SkillRecord,
  WorldMapForMap,
  WorldMapLinkRecord,
  WorldMapMarkerMapRecord,
  WorldMapMarkerRecord,
  WorldMapMarkerWithMaps,
  WorldMapRecord,
} from '../types';
import type { SpawnRateRule } from '../../serverProfiles/types';
import * as grind from './grind';
import * as items from './items';
import * as chairs from './chairs';
import * as consumableSpecs from './consumableSpecs';
import * as equips from './equips';
import * as facets from './facets';
import * as mobs from './mobs';
import * as npcs from './npcs';
import * as maps from './maps';
import * as worldMaps from './worldMaps';
import * as quests from './quests';
import * as questChains from './questChains';
import * as jobs from './jobs';
import * as skills from './skills';
import * as search from './search';
import * as datasets from './datasets';
import {
  clearAllData,
  countOf,
  getActiveServerProfile,
  getInstalledDataset,
  getMeta,
  markPendingRebuild,
  setInstalledDataset,
  setServerProfileConfig,
} from './meta';

export { gameDataPreMigrateReset } from './meta';

/** Methods that write game tables; the hidden-entry views must be off while they run. */
const WRITE_METHOD =
  /^(upsert|replace|reconcile|computeAndStore|record|clear|setServerProfile|setInstalled)/;

export class DbApi implements GameDatabase {
  private showHidden = false;

  constructor(private readonly sql: Sqlite) {
    const proto = Object.getPrototypeOf(this) as Record<string, unknown>;
    for (const name of Object.getOwnPropertyNames(proto)) {
      if (!WRITE_METHOD.test(name)) continue;
      const original = (proto[name] as (...args: unknown[]) => unknown).bind(this);
      // Writable and configurable, so a worker can still wrap the instance in a Proxy.
      Object.defineProperty(this, name, {
        value: (...args: unknown[]) => this.withViewsOff(() => original(...args)),
        writable: true,
        configurable: true,
      });
    }
  }

  private async withViewsOff<T>(fn: () => T | Promise<T>): Promise<T> {
    setHiddenViews(this.sql, false);
    try {
      return await fn();
    } finally {
      setHiddenViews(this.sql, !this.showHidden);
    }
  }

  async open(): Promise<DbStatus> {
    const result = await this.sql.open();
    if (result.didDestructiveReset) markPendingRebuild(this.sql);
    setHiddenViews(this.sql, !this.showHidden);
    return this.status();
  }

  // -- content rules ----------------------------------------------------------

  /** Apply a rules file (JSON text), or clear the current one with null. */
  async applyContentRules(json: string | null): Promise<ApplyReport> {
    const file = json === null ? null : parseRulesFile(json);
    setHiddenViews(this.sql, false);
    try {
      return applyRulesFile(this.sql, file);
    } finally {
      setHiddenViews(this.sql, !this.showHidden);
    }
  }

  async getContentRulesJson(): Promise<string | null> {
    return storedRulesFileJson(this.sql);
  }

  async setShowHiddenContent(show: boolean): Promise<void> {
    this.showHidden = show;
    setHiddenViews(this.sql, !show);
  }

  async getHiddenInfo(
    kind: HiddenKind,
    id: number,
  ): Promise<{ hidden: boolean; reason: string | null }> {
    return getHiddenReason(this.sql, kind, id);
  }

  async getAuthorEdits(
    kind: HiddenKind,
    id: number,
  ): Promise<{ field: string; note: string | null }[]> {
    return getAuthorEdits(this.sql, kind, id);
  }

  async contentRuleMatches(
    rule: Pick<ContentRule, 'type' | 'match' | 'conditions'>,
  ): Promise<number[]> {
    return ruleMatches(this.sql, rule);
  }

  async status(): Promise<DbStatus> {
    const schemaVersion = Number(this.sql.selectValue('SELECT MAX(version) FROM _migrations') ?? 0);
    // A missing/non-numeric key reads as 0 — below the minimum supported
    // revision, so a pre-tracking database is flagged for reinitialization.
    const dataRevision = Number(getMeta(this.sql, 'data_revision') ?? 0) || 0;
    // Set when open()/importBytes destructively cleared an incompatible cache.
    // Distinguishes "library was wiped, must rebuild" from a genuine first run,
    // since both leave empty tables. Cleared by the next successful run.
    const pendingRebuild = getMeta(this.sql, 'pending_rebuild') === '1';
    return {
      schemaVersion,
      dataRevision,
      pendingRebuild,
      backend: this.sql.backend,
      fallbackReason: this.sql.fallbackReason,
      fallbackDetail: this.sql.fallbackDetail,
      counts: {
        items: countOf(this.sql, 'items'),
        equips: countOf(this.sql, 'equips'),
        mobs: countOf(this.sql, 'mobs'),
        npcs: countOf(this.sql, 'npcs'),
        maps: countOf(this.sql, 'maps'),
        worldMaps: countOf(this.sql, 'world_maps'),
        quests: countOf(this.sql, 'quests'),
        questChains: countOf(this.sql, 'quest_chains'),
        skills: countOf(this.sql, 'skills'),
        jobs: countOf(this.sql, 'jobs'),
        datasets: countOf(this.sql, 'datasets'),
      },
    };
  }

  // -- items ------------------------------------------------------------------

  async upsertItem(item: ItemRecord): Promise<void> {
    items.upsertItem(this.sql, item);
  }

  async upsertItems(list: ItemRecord[]): Promise<number> {
    return items.upsertItems(this.sql, list);
  }

  async getItem(id: number): Promise<ItemRecord | null> {
    return items.getItem(this.sql, id);
  }

  async getItems(ids: readonly number[]): Promise<ItemRecord[]> {
    return items.getItems(this.sql, ids);
  }

  async getItemIcon(id: number): Promise<Uint8Array | null> {
    return items.getItemIcon(this.sql, id);
  }

  async listItems(
    opts: ListOptsBase & { category?: string } = {},
  ): Promise<PageResult<ItemListRow>> {
    return items.listItems(this.sql, opts);
  }

  async listItemCategories(): Promise<string[]> {
    return items.listItemCategories(this.sql);
  }

  // -- chairs -----------------------------------------------------------------

  async upsertChairs(list: ChairRecord[]): Promise<number> {
    return chairs.upsertChairs(this.sql, list);
  }

  async getChair(itemId: number): Promise<ChairRecord | null> {
    return chairs.getChair(this.sql, itemId);
  }

  // -- consumable specs -------------------------------------------------------

  async upsertConsumableSpecs(list: ConsumableSpecRecord[]): Promise<number> {
    return consumableSpecs.upsertConsumableSpecs(this.sql, list);
  }

  async getConsumableSpec(itemId: number): Promise<ConsumableSpecRecord | null> {
    return consumableSpecs.getConsumableSpec(this.sql, itemId);
  }

  // -- equips -----------------------------------------------------------------

  async upsertEquip(equip: EquipRecord): Promise<void> {
    equips.upsertEquip(this.sql, equip);
  }

  async upsertEquips(list: EquipRecord[]): Promise<number> {
    return equips.upsertEquips(this.sql, list);
  }

  async getEquip(id: number): Promise<EquipRecord | null> {
    return equips.getEquip(this.sql, id);
  }

  async getEquipIcon(id: number): Promise<Uint8Array | null> {
    return equips.getEquipIcon(this.sql, id);
  }

  async listEquips(
    opts: ListOptsBase & { slot?: string; kind?: 'equip' | 'weapon' } = {},
  ): Promise<PageResult<EquipRecord>> {
    return equips.listEquips(this.sql, opts);
  }

  async listEquipSlots(): Promise<string[]> {
    return equips.listEquipSlots(this.sql);
  }

  async listEquipTypes(): Promise<string[]> {
    return equips.listEquipTypes(this.sql);
  }

  async countMatchingMany(
    source: FacetSource,
    filterSets: readonly Record<string, ColumnFilter>[],
    context?: FilterContext,
  ): Promise<number[]> {
    return facets.countMatchingMany(this.sql, source, filterSets, context);
  }

  async matchingNames(
    source: FacetSource,
    filters: Record<string, ColumnFilter>,
    limit: number,
    context?: FilterContext,
  ): Promise<{ id: number; name: string }[]> {
    return facets.matchingNames(this.sql, source, filters, limit, context);
  }

  async matchingIds(
    source: FacetSource,
    filters: Record<string, ColumnFilter>,
    context?: FilterContext,
  ): Promise<number[]> {
    return facets.matchingIds(this.sql, source, filters, context);
  }

  async columnHistogram(
    source: FacetSource,
    columnId: string,
    bins: number,
    filters: Record<string, ColumnFilter>,
    context?: FilterContext,
  ): Promise<ColumnHistogram | null> {
    return facets.columnHistogram(this.sql, source, columnId, bins, filters, context);
  }

  // -- mobs -------------------------------------------------------------------

  async upsertMobs(list: MobRecord[]): Promise<number> {
    return mobs.upsertMobs(this.sql, list);
  }

  async getMobIcon(id: number): Promise<Uint8Array | null> {
    return mobs.getMobIcon(this.sql, id);
  }

  async getMob(id: number): Promise<MobView | null> {
    return mobs.getMob(this.sql, id);
  }

  async listMobs(opts: ListOptsBase = {}): Promise<PageResult<MobView>> {
    return mobs.listMobs(this.sql, opts);
  }

  async getMobDrops(mobId: number): Promise<MobDropWithName[]> {
    return mobs.getMobDrops(this.sql, mobId);
  }

  async getItemDroppedBy(
    itemId: number,
  ): Promise<{ mobId: number; name: string; level: number | null }[]> {
    return mobs.getItemDroppedBy(this.sql, itemId);
  }

  async getItemSoldBy(itemId: number): Promise<sources.ItemSeller[]> {
    return sources.getItemSoldBy(this.sql, itemId);
  }

  async getItemNamedSources(itemId: number): Promise<sources.ItemNamedSource[]> {
    return sources.getItemNamedSources(this.sql, itemId);
  }

  async getNpcShop(npcId: number): Promise<sources.ShopOffer[]> {
    return sources.getNpcShop(this.sql, npcId);
  }

  async getMobMaps(mobId: number): Promise<MobMapAppearance[]> {
    return mobs.getMobMaps(this.sql, mobId);
  }

  async getMobSummonedFrom(mobId: number): Promise<MobSummonSource[]> {
    return mobs.getMobSummonedFrom(this.sql, mobId);
  }

  async getMobGrindScores(mobId: number, spawnRate?: SpawnRateRule): Promise<GrindScore[]> {
    return grind.getMobGrindScores(this.sql, mobId, spawnRate);
  }

  async getMapGrindScores(mapId: number, spawnRate?: SpawnRateRule): Promise<GrindScore[]> {
    return grind.getMapGrindScores(this.sql, mapId, spawnRate);
  }

  async replaceMobBookMaps(rows: MobBookMapRecord[]): Promise<void> {
    mobs.replaceMobBookMaps(this.sql, rows);
  }

  async replaceMobDrops(drops: MobDropRecord[]): Promise<void> {
    mobs.replaceMobDrops(this.sql, drops);
  }

  async getMobSpawnedBy(mobId: number): Promise<MobSpawnSource[]> {
    return mobs.getMobSpawnedBy(this.sql, mobId);
  }

  async getMobSpawns(mobId: number): Promise<MobSpawnTarget[]> {
    return mobs.getMobSpawns(this.sql, mobId);
  }

  async replaceMobSummons(summons: MobSummonRecord[]): Promise<void> {
    mobs.replaceMobSummons(this.sql, summons);
  }

  async getMobComparison(
    mobId: number,
    metric: MobComparisonMetric,
  ): Promise<MobComparison | null> {
    return mobs.getMobComparison(this.sql, mobId, metric);
  }

  // -- npcs -------------------------------------------------------------------

  async upsertNpcs(list: NpcRecord[]): Promise<number> {
    return npcs.upsertNpcs(this.sql, list);
  }

  async reconcilePlaceholderNpcs(): Promise<number> {
    return npcs.reconcilePlaceholderNpcs(this.sql);
  }

  async getNpc(id: number): Promise<NpcRecord | null> {
    return npcs.getNpc(this.sql, id);
  }

  async getNpcIcon(id: number): Promise<Uint8Array | null> {
    return npcs.getNpcIcon(this.sql, id);
  }

  async listNpcs(opts: ListOptsBase = {}): Promise<PageResult<NpcRecord>> {
    return npcs.listNpcs(this.sql, opts);
  }

  async getNpcMaps(npcId: number): Promise<MapRecord[]> {
    return npcs.getNpcMaps(this.sql, npcId);
  }

  // -- maps -------------------------------------------------------------------

  async upsertMaps(list: MapRecord[]): Promise<number> {
    return maps.upsertMaps(this.sql, list);
  }

  async getMap(id: number): Promise<MapRecord | null> {
    return maps.getMap(this.sql, id);
  }

  async getMapMinimap(id: number): Promise<Uint8Array | null> {
    return maps.getMapMinimap(this.sql, id);
  }

  async upsertMapMarks(list: MapMarkRecord[]): Promise<number> {
    return maps.upsertMapMarks(this.sql, list);
  }

  async getMapMark(id: number): Promise<Uint8Array | null> {
    return maps.getMapMark(this.sql, id);
  }

  async listMaps(opts: ListOptsBase = {}): Promise<PageResult<MapRecord>> {
    return maps.listMaps(this.sql, opts);
  }

  async getMapNpcs(mapId: number): Promise<MapNpcWithName[]> {
    return maps.getMapNpcs(this.sql, mapId);
  }

  async getMapMobs(mapId: number): Promise<MapMobWithName[]> {
    return maps.getMapMobs(this.sql, mapId);
  }

  async getMapPortals(mapId: number): Promise<MapPortalWithName[]> {
    return maps.getMapPortals(this.sql, mapId);
  }

  async getMapPortalsInto(mapId: number): Promise<InboundMapPortal[]> {
    return maps.getMapPortalsInto(this.sql, mapId);
  }

  async getMapMobSpawns(mapId: number): Promise<MapMobSpawnWithName[]> {
    return maps.getMapMobSpawns(this.sql, mapId);
  }

  async replaceMapLife(rows: {
    npcs: MapNpcRecord[];
    mobs: MapMobRecord[];
    portals: MapPortalRecord[];
    mobSpawns: MapMobSpawnRecord[];
  }): Promise<void> {
    maps.replaceMapLife(this.sql, rows);
  }

  async replaceMapMobGrind(rows: MapMobGrindRecord[]): Promise<void> {
    grind.replaceMapMobGrind(this.sql, rows);
  }

  // -- world maps -------------------------------------------------------------

  async upsertWorldMaps(list: WorldMapRecord[]): Promise<number> {
    return worldMaps.upsertWorldMaps(this.sql, list);
  }

  async upsertWorldMapMarkers(list: WorldMapMarkerRecord[]): Promise<number> {
    return worldMaps.upsertWorldMapMarkers(this.sql, list);
  }

  async upsertWorldMapMarkerMaps(list: WorldMapMarkerMapRecord[]): Promise<number> {
    return worldMaps.upsertWorldMapMarkerMaps(this.sql, list);
  }

  async getWorldMap(id: string): Promise<WorldMapRecord | null> {
    return worldMaps.getWorldMap(this.sql, id);
  }

  async upsertWorldMapLinks(list: WorldMapLinkRecord[]): Promise<number> {
    return worldMaps.upsertWorldMapLinks(this.sql, list);
  }

  async getWorldMapMarkers(worldMapId: string): Promise<WorldMapMarkerWithMaps[]> {
    return worldMaps.getWorldMapMarkers(this.sql, worldMapId);
  }

  async getWorldMapLinks(worldMapId: string): Promise<WorldMapLinkRecord[]> {
    return worldMaps.getWorldMapLinks(this.sql, worldMapId);
  }

  async findWorldMapsForMap(mapId: number): Promise<WorldMapForMap[]> {
    return worldMaps.findWorldMapsForMap(this.sql, mapId);
  }

  // -- quests -----------------------------------------------------------------

  async upsertQuests(list: QuestRecord[]): Promise<number> {
    return quests.upsertQuests(this.sql, list);
  }

  async getQuest(id: number): Promise<QuestRecord | null> {
    return quests.getQuest(this.sql, id);
  }

  async getQuestsMany(ids: readonly number[]): Promise<QuestRecord[]> {
    return quests.getQuestsMany(this.sql, ids);
  }

  async listQuests(
    opts: ListOptsBase & { parent?: string; context?: FilterContext } = {},
  ): Promise<PageResult<QuestRecord>> {
    return quests.listQuests(this.sql, opts);
  }

  async listQuestParents(): Promise<string[]> {
    return quests.listQuestParents(this.sql);
  }

  async listQuestLevelBandCounts(bandSize?: number): Promise<LevelBandCount[]> {
    return quests.listQuestLevelBandCounts(this.sql, bandSize);
  }

  async getQuestRequirements(questId: number): Promise<QuestRequirementWithName[]> {
    return quests.getQuestRequirements(this.sql, questId);
  }

  async getQuestRequirementsMany(questIds: readonly number[]): Promise<QuestRequirementWithName[]> {
    return quests.getQuestRequirementsMany(this.sql, questIds);
  }

  async getQuestRewards(questId: number): Promise<QuestRewardWithName[]> {
    return quests.getQuestRewards(this.sql, questId);
  }

  async getQuestRewardsMany(questIds: readonly number[]): Promise<QuestRewardWithName[]> {
    return quests.getQuestRewardsMany(this.sql, questIds);
  }

  async getNpcQuests(npcId: number): Promise<QuestSummary[]> {
    return quests.getNpcQuests(this.sql, npcId);
  }

  async getItemQuests(itemId: number): Promise<QuestSummary[]> {
    return quests.getItemQuests(this.sql, itemId);
  }

  async getItemRewardingQuests(itemId: number): Promise<QuestSummary[]> {
    return quests.getItemRewardingQuests(this.sql, itemId);
  }

  async getMobQuests(mobId: number): Promise<QuestSummary[]> {
    return quests.getMobQuests(this.sql, mobId);
  }

  async replaceQuestRelations(rows: {
    requirements: QuestRequirementRecord[];
    rewards: QuestRewardRecord[];
  }): Promise<void> {
    quests.replaceQuestRelations(this.sql, rows);
  }

  // -- quest chains -----------------------------------------------------------

  async computeAndStoreQuestChains(): Promise<number> {
    return questChains.computeAndStoreQuestChains(this.sql);
  }

  async getQuestChain(id: number): Promise<QuestChainDetail | null> {
    return questChains.getQuestChain(this.sql, id);
  }

  async getQuestChainsMany(ids: readonly number[]): Promise<QuestChainDetail[]> {
    return questChains.getQuestChainsMany(this.sql, ids);
  }

  async listQuestChains(
    opts: ListOptsBase & { parent?: string } = {},
  ): Promise<PageResult<QuestChainListRow>> {
    return questChains.listQuestChains(this.sql, opts);
  }

  async listQuestChainParents(): Promise<string[]> {
    return questChains.listQuestChainParents(this.sql);
  }

  async getChainForQuest(questId: number): Promise<QuestChainRecord | null> {
    return questChains.getChainForQuest(this.sql, questId);
  }

  async getQuestChainMemberIds(chainIds: readonly number[]): Promise<Record<number, number[]>> {
    return questChains.getQuestChainMemberIds(this.sql, chainIds);
  }

  async getQuestSuggestions(input: QuestSuggestionInput): Promise<QuestSuggestions> {
    return suggestions.getQuestSuggestions(this.sql, input);
  }

  async getStartableQuestIds(input: StartableQuestInput): Promise<number[]> {
    return suggestions.getStartableQuestIds(this.sql, input);
  }

  async getQuestStartBlockers(input: StartableQuestInput): Promise<QuestStartBlocker[]> {
    return suggestions.getQuestStartBlockers(this.sql, input);
  }

  async getTrainingSuggestions(input: TrainingSuggestionInput): Promise<TrainingSuggestions> {
    return suggestions.getTrainingSuggestions(this.sql, input);
  }

  async listWorldMapAreas(): Promise<WorldMapArea[]> {
    return suggestions.listWorldMapAreas(this.sql);
  }

  async getQuestPrerequisiteClosure(questId: number): Promise<number[]> {
    return quests.getQuestPrerequisiteClosure(this.sql, questId);
  }

  async getQuestPrerequisitesMany(questIds: readonly number[]): Promise<Record<number, number[]>> {
    return quests.getQuestPrerequisitesMany(this.sql, questIds);
  }

  // -- jobs -------------------------------------------------------------------

  async upsertJobs(list: JobRecord[]): Promise<number> {
    return jobs.upsertJobs(this.sql, list);
  }

  async getJob(id: number): Promise<JobRecord | null> {
    return jobs.getJob(this.sql, id);
  }

  async listJobs(): Promise<JobRecord[]> {
    return jobs.listJobs(this.sql);
  }

  async getClassWeaponFacts(): Promise<ClassWeaponFacts> {
    return jobs.getClassWeaponFacts(this.sql);
  }

  // -- skills -----------------------------------------------------------------

  async upsertSkills(list: SkillRecord[]): Promise<number> {
    return skills.upsertSkills(this.sql, list);
  }

  async getSkill(id: number): Promise<SkillRecord | null> {
    return skills.getSkill(this.sql, id);
  }

  async getSkillIcon(id: number): Promise<Uint8Array | null> {
    return skills.getSkillIcon(this.sql, id);
  }

  async listSkills(opts: ListOptsBase = {}): Promise<PageResult<SkillRecord>> {
    return skills.listSkills(this.sql, opts);
  }

  async getSkillLevels(skillId: number): Promise<SkillLevelRecord[]> {
    return skills.getSkillLevels(this.sql, skillId);
  }

  async getSkillPrerequisites(skillId: number): Promise<SkillPrerequisiteWithName[]> {
    return skills.getSkillPrerequisites(this.sql, skillId);
  }

  async getSkillsRequiring(skillId: number): Promise<SkillPrerequisiteWithName[]> {
    return skills.getSkillsRequiring(this.sql, skillId);
  }

  async getSkillQuests(skillId: number): Promise<QuestSummary[]> {
    return skills.getSkillQuests(this.sql, skillId);
  }

  async replaceSkillRelations(rows: {
    levels: SkillLevelRecord[];
    prerequisites: SkillPrerequisiteRecord[];
  }): Promise<void> {
    skills.replaceSkillRelations(this.sql, rows);
  }

  // -- search / datasets ------------------------------------------------------

  async listSearchEntries(): Promise<SearchEntry[]> {
    return search.listSearchEntries(this.sql);
  }

  async getEntitySummariesByIds(
    entityType: EntityKind,
    ids: readonly number[],
  ): Promise<EntitySummary[]> {
    return search.getEntitySummariesByIds(this.sql, entityType, ids);
  }

  async recordDataset(input: {
    label: string;
    wzVersion: string;
    sourceKind?: 'wz' | 'img';
    files: DatasetFileRef[];
    notes?: string;
    totalMs?: number;
    ok?: boolean;
    extractors?: ExtractorResultRecord[];
  }): Promise<DatasetRecord> {
    return datasets.recordDataset(this.sql, input);
  }

  async listDatasets(): Promise<DatasetRecord[]> {
    return datasets.listDatasets(this.sql);
  }

  async listLoadedFileNames(): Promise<string[]> {
    return datasets.listLoadedFileNames(this.sql);
  }

  async findFileByHash(hash: string): Promise<DatasetFileRef | null> {
    return datasets.findFileByHash(this.sql, hash);
  }

  // -- lifecycle / meta -------------------------------------------------------

  async exportBytes(): Promise<Uint8Array> {
    return this.sql.exportBytes();
  }

  async importBytes(
    bytes: Uint8Array,
  ): Promise<{ backend: 'opfs' | 'memory'; schemaVersion: number }> {
    const result = await this.sql.importBytes(bytes);
    // An incompatible backup gets cleared on import too; flag the rebuild so
    // the UI explains it instead of dropping the user into a blank wiki.
    if (result.didDestructiveReset) markPendingRebuild(this.sql);
    setHiddenViews(this.sql, !this.showHidden);
    return { backend: result.backend, schemaVersion: result.schemaVersion };
  }

  async getActiveServerProfile(): Promise<unknown> {
    return getActiveServerProfile(this.sql);
  }

  async setServerProfileConfig(profile: { id: string }): Promise<void> {
    setServerProfileConfig(this.sql, profile);
  }

  async getInstalledDataset(): Promise<InstalledDatasetRecord | null> {
    return getInstalledDataset(this.sql);
  }

  async setInstalledDataset(record: InstalledDatasetRecord): Promise<void> {
    setInstalledDataset(this.sql, record);
  }

  async clearAllData(): Promise<void> {
    clearAllData(this.sql);
  }
}
