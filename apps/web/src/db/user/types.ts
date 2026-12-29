// Public types for the user-data DB layer.
//
// User data (collections, memberships) lives in a separate OPFS SQLite file
// from the parsed game data so it survives WZ re-imports and exports
// independently. These types cross the worker boundary, so they must be
// structured-cloneable.

import type { EntityKind } from '@scrolled/game-db/db/types';
import type {
  ApplyResult,
  OutboxChange,
  SyncEntity,
  SyncMeta,
  TaggedRow,
} from '@scrolled/sync-core';
import type { BootstrapAction } from './queries/sync';
import type { CollectionsExportJson, ImportConflictMode, ImportReport } from './collectionsJson';

export type CollectionEntityType = Extract<
  EntityKind,
  'item' | 'equip' | 'mob' | 'npc' | 'map' | 'quest' | 'questChain' | 'skill'
>;

export const COLLECTION_ENTITY_TYPES = [
  'item',
  'equip',
  'mob',
  'npc',
  'map',
  'quest',
  'questChain',
  'skill',
] as const satisfies readonly CollectionEntityType[];

/** The list page a saved search belongs to; weapons have their own page apart from equips. */
export type SavedSearchScope = CollectionEntityType | 'weapon';

export const SAVED_SEARCH_SCOPES = [
  ...COLLECTION_ENTITY_TYPES,
  'weapon',
] as const satisfies readonly SavedSearchScope[];

/**
 * Linear-backlog-style display options persisted per collection. Each
 * collection remembers its preferred grouping axes, sort key, and
 * direction so revisits land on the same view.
 *
 * `grouping` is the OUTER axis; `subgrouping` is the INNER axis nested
 * inside it. `'none'` means flat for that level. When `sortKey` is
 * `'manual'`, drag-and-drop reorders are honored via `position`; any
 * other sort sources its order from the named member field.
 */
export type CollectionGrouping = 'none' | 'group' | 'type';
export type CollectionSortKey = 'manual' | 'name' | 'added' | 'done' | 'quantity';
export type CollectionSortDir = 'asc' | 'desc';

export const COLLECTION_GROUPINGS = [
  'none',
  'group',
  'type',
] as const satisfies readonly CollectionGrouping[];
export const COLLECTION_SORT_KEYS = [
  'manual',
  'name',
  'added',
  'done',
  'quantity',
] as const satisfies readonly CollectionSortKey[];
export const COLLECTION_SORT_DIRS = ['asc', 'desc'] as const satisfies readonly CollectionSortDir[];

export interface CollectionRecord {
  id: number;
  name: string;
  description: string | null;
  color: string | null;
  /** Lucide icon name; nullable so the UI can fall back to a default. */
  icon: string | null;
  createdAt: number;
  updatedAt: number;
  /** Surfaced by `listCollections` for the sidebar / index page. */
  memberCount: number;
  /** Pinned to the home page. */
  pinned: boolean;
  /** Sort key within the pinned grid; null when unpinned. */
  pinnedPosition: number | null;
  /** Outer grouping axis on the detail page. */
  grouping: CollectionGrouping;
  /** Inner (nested) grouping axis on the detail page. */
  subgrouping: CollectionGrouping;
  /** Sort key applied within the innermost bucket. */
  sortKey: CollectionSortKey;
  /** Sort direction applied alongside `sortKey`. */
  sortDir: CollectionSortDir;
}

/**
 * A named, user-defined group inside a single collection. The default
 * group is *implicit* — represented by `group_id IS NULL` on members,
 * never materialized as a row here.
 */
export interface CollectionGroup {
  id: number;
  collectionId: number;
  name: string;
  /** Optional multi-line blurb, shown on the collection detail page. */
  description: string | null;
  /** Order within the collection's group list (0-based, dense). */
  position: number;
  createdAt: number;
  updatedAt: number;
}

export interface UpdateGroupPatch {
  name?: string;
  description?: string | null;
}

export interface CollectionMember {
  collectionId: number;
  entityType: CollectionEntityType;
  entityId: number;
  note: string | null;
  /** Target count for farming/tracker use cases. Null when not used. */
  quantity: number | null;
  done: boolean;
  addedAt: number;
  /** Owning group; null means the default (implicit) group. */
  groupId: number | null;
  /** Order within (collectionId, groupId). 0-based, dense. */
  position: number;
}

export interface CreateCollectionInput {
  name: string;
  description?: string | null;
  color?: string | null;
  icon?: string | null;
}

export interface AddMemberOptions {
  note?: string | null;
  quantity?: number | null;
  done?: boolean;
  /**
   * Target group for the new row. Null (or omitted) lands it in the
   * default implicit group. Ignored on conflict — re-adding an existing
   * member preserves its current group and position so manual ordering
   * isn't disturbed; use {@link UserDatabase.moveMember} to relocate.
   */
  groupId?: number | null;
}

export interface UpdateMemberPatch {
  note?: string | null;
  quantity?: number | null;
  done?: boolean;
}

export interface UpdateCollectionPatch {
  name?: string;
  description?: string | null;
  color?: string | null;
  icon?: string | null;
  grouping?: CollectionGrouping;
  subgrouping?: CollectionGrouping;
  sortKey?: CollectionSortKey;
  sortDir?: CollectionSortDir;
}

export interface EntityRef {
  entityType: CollectionEntityType;
  entityId: number;
}

/** A bulk-add ref that may carry the same per-member metadata as
 *  {@link AddMemberOptions}. Metadata is written only when the row is newly
 *  inserted; existing members keep their group, position, and metadata. */
export interface BulkAddRef extends EntityRef {
  note?: string | null;
  quantity?: number | null;
  done?: boolean;
}

/**
 * Per-collection membership info for a single entity. Carries both the
 * collection's display fields (name/icon/color) and the membership-row's
 * own state (note/quantity/done), so the picker can show and edit member
 * metadata in-place without a second query. The badge strip ignores the
 * member fields and uses only the display ones.
 */
export interface MembershipBadge {
  collectionId: number;
  name: string;
  description: string | null;
  icon: string | null;
  color: string | null;
  /** The placement's group; null means the default (implicit) group. An entity
   *  in more than one group of a collection yields one badge per placement. */
  groupId: number | null;
  groupName: string | null;
  note: string | null;
  quantity: number | null;
  done: boolean;
}

export interface BulkAddResult {
  added: number;
  skipped: number;
  /** The refs actually inserted, so an undo removes exactly these. */
  addedRefs: EntityRef[];
}

/** A user-saved listing filter (entity + URL params). Replayed by navigating
 *  to `<listing>?<params>`. */
export interface PinnedSearchRecord {
  id: number;
  name: string;
  entity: SavedSearchScope;
  /** URL search params for the target listing (e.g. f_level_min=50, q=foo). */
  params: Record<string, string>;
  /** Icon registry key; null uses the default. */
  icon: string | null;
  /** Colour registry key; null uses the default. */
  color: string | null;
  /** Order within the scope's shelf; null sorts after positioned rows. */
  position: number | null;
  /** Shown in Home's saved-search row. */
  pinned: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface CreatePinnedSearchInput {
  name: string;
  entity: SavedSearchScope;
  params: Record<string, string>;
  icon?: string | null;
  color?: string | null;
  pinned?: boolean;
}

export interface UpdatePinnedSearchPatch {
  name?: string;
  params?: Record<string, string>;
  icon?: string | null;
  color?: string | null;
  pinned?: boolean;
}

/** Optional character stats; each is null until the player enters it. */
export interface CharacterStats {
  str: number | null;
  dex: number | null;
  int: number | null;
  luk: number | null;
}

/** A saved player character. `key` is its synced identity, stable across renames. */
export interface CharacterRecord {
  id: number;
  key: string;
  name: string;
  /** A job id in the installed dataset's numbering; null when not chosen. */
  jobId: number | null;
  level: number;
  stats: CharacterStats;
  /** Colour registry key; null uses the default. */
  color: string | null;
  /** When it was last made active; 0 when never. */
  lastUsedAt: number;
  createdAt: number;
  updatedAt: number;
}

export interface CreateCharacterInput {
  name: string;
  jobId?: number | null;
  level: number;
  stats?: Partial<CharacterStats>;
  color?: string | null;
}

export interface UpdateCharacterPatch {
  name?: string;
  jobId?: number | null;
  level?: number;
  stats?: Partial<CharacterStats>;
  color?: string | null;
}

/** A row in the synced `user_settings` key-value table. Value is an opaque
 *  JSON string; the consumer parses + validates it with its own schema. */
export interface UserSettingRecord {
  key: string;
  value: string;
  updatedAt: number;
}

/** A recently-viewed entity, newest first. `name` is a local display label
 *  resolved from the game DB; it is not part of the sync contract. */
export interface RecentEntityRecord {
  entity: EntityKind;
  id: number;
  name: string;
  viewedAt: number;
}

/** A recent search query, newest first. */
export interface RecentQueryRecord {
  query: string;
  ranAt: number;
}

export interface UserDbStatus {
  schemaVersion: number;
  backend: 'opfs' | 'memory';
  /**
   * Short, user-facing explanation of why the in-memory fallback was used.
   * Null when `backend === 'opfs'` or when no fallback diagnosis is
   * available.
   */
  fallbackReason: string | null;
  /**
   * Verbose diagnostics behind the in-memory fallback — raw error plus the
   * capability probe. Null when `backend === 'opfs'`. Shown only in the
   * "Advanced" disclosure of the storage-unavailable screen.
   */
  fallbackDetail: string | null;
  counts: {
    collections: number;
    members: number;
    pinnedSearches: number;
    /** Pending local changes awaiting sync (docs/sync_design.md). */
    outbox: number;
  };
}

/**
 * Boundary contract for the user DB.
 */
export interface UserDatabase {
  open(): Promise<UserDbStatus>;
  status(): Promise<UserDbStatus>;

  listCollections(): Promise<CollectionRecord[]>;
  getCollection(id: number): Promise<CollectionRecord | null>;
  createCollection(input: CreateCollectionInput): Promise<CollectionRecord>;
  updateCollection(id: number, patch: UpdateCollectionPatch): Promise<CollectionRecord>;
  deleteCollection(id: number): Promise<void>;
  /** Pin or unpin a collection. Pinning appends to the end of the pinned
   *  grid; unpinning clears the position. */
  setCollectionPinned(id: number, pinned: boolean): Promise<CollectionRecord>;

  listGroups(collectionId: number): Promise<CollectionGroup[]>;
  createGroup(
    collectionId: number,
    name: string,
    description?: string | null,
  ): Promise<CollectionGroup>;
  /** Create several groups at once. Names that already exist return the
   *  existing group rather than erroring. */
  createGroups(collectionId: number, names: readonly string[]): Promise<CollectionGroup[]>;
  /** Get the named group, creating it if absent. */
  ensureGroup(collectionId: number, name: string): Promise<CollectionGroup>;
  renameGroup(groupId: number, name: string): Promise<CollectionGroup>;
  /** Update a group's name and/or description. */
  updateGroup(groupId: number, patch: UpdateGroupPatch): Promise<CollectionGroup>;
  deleteGroup(groupId: number): Promise<void>;
  /** Persist a new ordering of the collection's groups (top to bottom). */
  reorderGroups(collectionId: number, orderedGroupIds: readonly number[]): Promise<void>;
  /**
   * Move a placement from `sourceGroupId` to a target group + position. Both
   * group ids may be null for the default (implicit) group. `targetIndex` is
   * 0-based; pass the destination bucket length to drop at the end. A
   * cross-group move onto a group already holding the entity is a no-op.
   * Re-densifies positions in both buckets in one transaction.
   */
  moveMember(
    collectionId: number,
    entityType: CollectionEntityType,
    entityId: number,
    sourceGroupId: number | null,
    targetGroupId: number | null,
    targetIndex: number,
  ): Promise<void>;

  listMembers(collectionId: number): Promise<CollectionMember[]>;
  addMember(
    collectionId: number,
    entityType: CollectionEntityType,
    entityId: number,
    opts?: AddMemberOptions,
  ): Promise<void>;
  /** Remove a single placement — the entity's membership in one group
   *  (`groupId` null for the default group). */
  removeMember(
    collectionId: number,
    entityType: CollectionEntityType,
    entityId: number,
    groupId: number | null,
  ): Promise<void>;
  /** Remove every placement of an entity from a collection, across all groups. */
  removeEntity(
    collectionId: number,
    entityType: CollectionEntityType,
    entityId: number,
  ): Promise<void>;
  /** Update one placement's metadata (`groupId` null for the default group). */
  updateMember(
    collectionId: number,
    entityType: CollectionEntityType,
    entityId: number,
    groupId: number | null,
    patch: UpdateMemberPatch,
  ): Promise<void>;
  /**
   * Insert many members. Existing rows (same entityType + entityId) are
   * skipped without touching their group/position. New rows land at the
   * tail of `groupId`'s bucket — pass `null` (or omit) for the default
   * implicit group.
   */
  bulkAddMembers(
    collectionId: number,
    refs: readonly BulkAddRef[],
    groupId?: number | null,
  ): Promise<BulkAddResult>;
  bulkRemoveMembers(collectionId: number, refs: readonly EntityRef[]): Promise<void>;
  /** Remove these entities' placements in one group (null = ungrouped), leaving other groups alone. */
  removePlacements(
    collectionId: number,
    refs: readonly EntityRef[],
    groupId: number | null,
  ): Promise<void>;

  /** Collections that contain the given (entityType, entityId). */
  listMembershipsFor(
    entityType: CollectionEntityType,
    entityId: number,
  ): Promise<MembershipBadge[]>;

  exportCollectionJson(id: number): Promise<CollectionsExportJson>;
  exportAllJson(): Promise<CollectionsExportJson>;
  importJson(payload: unknown, conflict: ImportConflictMode): Promise<ImportReport>;

  listPinnedSearches(): Promise<PinnedSearchRecord[]>;
  getPinnedSearch(id: number): Promise<PinnedSearchRecord | null>;
  createPinnedSearch(input: CreatePinnedSearchInput): Promise<PinnedSearchRecord>;
  updatePinnedSearch(id: number, patch: UpdatePinnedSearchPatch): Promise<PinnedSearchRecord>;
  deletePinnedSearch(id: number): Promise<void>;
  /** Rewrite the shelf order of one scope's saved searches, first id first. */
  reorderPinnedSearches(ids: readonly number[]): Promise<void>;

  /** Most recently used first. */
  listCharacters(): Promise<CharacterRecord[]>;
  /** Rejects past the character cap; the new character becomes the most recently used. */
  createCharacter(input: CreateCharacterInput): Promise<CharacterRecord>;
  updateCharacter(id: number, patch: UpdateCharacterPatch): Promise<CharacterRecord>;
  /** Mark a character as just used, which makes it the active one. */
  touchCharacter(id: number): Promise<CharacterRecord>;
  deleteCharacter(id: number): Promise<void>;
  /** Quest ids the character has marked finished. */
  listDoneQuestIds(characterId: number): Promise<number[]>;
  /** Finished-quest count keyed by character id. */
  countDoneQuests(): Promise<Record<number, number>>;
  /** Returns the ids that weren't already marked, for an exact Undo. */
  markQuestsDone(characterId: number, questIds: readonly number[]): Promise<number[]>;
  unmarkQuests(characterId: number, questIds: readonly number[]): Promise<void>;

  /** User setting read; null when the key has never been written. */
  getUserSetting(key: string): Promise<UserSettingRecord | null>;
  /** Insert or update a user setting. Value is the consumer's already-
   *  serialized JSON string. */
  setUserSetting(key: string, value: string): Promise<UserSettingRecord>;
  /** All rows — used by the JSON export. */
  listUserSettings(): Promise<UserSettingRecord[]>;
  deleteUserSetting(key: string): Promise<void>;

  /** Recently-viewed entities, newest first (capped). */
  listRecentEntities(): Promise<RecentEntityRecord[]>;
  /** Recent search queries, newest first (capped). */
  listRecentQueries(): Promise<RecentQueryRecord[]>;
  /** Record (or coalesce) a viewed entity. `viewedAt` defaults to now;
   *  pass an explicit timestamp when migrating historical data. */
  trackRecentEntity(entity: EntityKind, id: number, name: string, viewedAt?: number): Promise<void>;
  /** Record (or coalesce) a search query. */
  trackRecentQuery(query: string, ranAt?: number): Promise<void>;
  /** Clear all recents of one kind. */
  clearRecents(kind: 'entity' | 'query'): Promise<void>;

  getSyncMeta(): Promise<SyncMeta>;
  setSyncCursor(cursor: string): Promise<void>;
  /** Forget the account this DB belongs to, keeping its data. */
  detachSyncAccount(): Promise<void>;
  pendingSyncCount(): Promise<number>;
  /** Reconcile the local DB with a signing-in account before the first sync
   *  cycle: adopt anonymous data, reset on an account switch, or resume. */
  bootstrapSyncAccount(accountId: string): Promise<BootstrapAction>;
  /** Next batch of pending local changes, coalesced to one per record. */
  drainOutbox(limit: number): Promise<OutboxChange[]>;
  markOutboxSynced(seqs: number[], applied: { key: string; seq: number }[]): Promise<number>;
  /** Apply backend rows in one transaction. Returns the TanStack query-key roots
   *  to invalidate. */
  applyRemoteRows(rows: TaggedRow[]): Promise<ApplyResult>;
  /** Rebuild local synced state from a full backend snapshot. */
  replaceAllFromSnapshot(rows: TaggedRow[]): Promise<ApplyResult>;
  /** Adopt the backend's key for a record minted locally under a different one. */
  rekeyLocal(entity: SyncEntity, fromKey: string, toKey: string): Promise<void>;

  /** Serialize the live user.sqlite3 to a Uint8Array. */
  exportBytes(): Promise<Uint8Array>;
  /** Replace the live user.sqlite3 with the given bytes. Migrations run
   *  afterwards so an older export gets brought up to current. */
  importBytes(bytes: Uint8Array): Promise<{ backend: 'opfs' | 'memory'; schemaVersion: number }>;
}
