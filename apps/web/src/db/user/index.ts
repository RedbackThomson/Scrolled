// User-data DB layer.
//
// Separate from the game-data DB so it survives WZ re-imports and can be
// exported/managed independently. Public surface: types + a comlink-wrapped
// client that talks to the user DB worker.

export type {
  AddMemberOptions,
  CharacterRecord,
  CharacterStats,
  CreateCharacterInput,
  UpdateCharacterPatch,
  BulkAddResult,
  CollectionEntityType,
  CollectionGroup,
  CollectionGrouping,
  CollectionMember,
  CollectionRecord,
  CollectionSortDir,
  CollectionSortKey,
  CreateCollectionInput,
  CreatePinnedSearchInput,
  EntityRef,
  MembershipBadge,
  PinnedSearchRecord,
  RecentEntityRecord,
  RecentQueryRecord,
  SavedSearchScope,
  UpdateCollectionPatch,
  UpdateMemberPatch,
  UpdatePinnedSearchPatch,
  UserDatabase,
  UserDbStatus,
  UserSettingRecord,
} from './types';
export type { BootstrapAction } from './queries/sync';
export type {
  CollectionBundleJson,
  CollectionMemberJson,
  CollectionsExportJson,
  ImportConflictMode,
  ImportReport,
  PinnedSearchJson,
} from './collectionsJson';
export { COLLECTIONS_JSON_VERSION } from './collectionsJson';
export {
  COLLECTION_ENTITY_TYPES,
  SAVED_SEARCH_SCOPES,
  COLLECTION_GROUPINGS,
  COLLECTION_SORT_DIRS,
  COLLECTION_SORT_KEYS,
} from './types';
export { getUserDbClient, terminateUserDbClient } from './client';
export {
  CHARACTER_LIMIT_MESSAGE,
  MAX_CHARACTERS,
  MAX_CHARACTER_LEVEL,
  MIN_CHARACTER_LEVEL,
} from './characterLimits';
