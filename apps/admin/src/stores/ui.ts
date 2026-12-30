import { create } from 'zustand';
import type { ColumnFilter } from '@scrolled/list-filters';
import type { ContentType, CorrectionResult } from '@scrolled/game-db/db/content';

export type Tab = 'browse' | 'rules' | 'sources' | 'save';

export interface Toast {
  id: number;
  message: string;
  undo?: boolean;
}

interface UiState {
  tab: Tab;
  /** Draft version the worker has applied; queries key on it. */
  applied: number;
  corrections: CorrectionResult[];
  applyMs: number;
  type: ContentType;
  /** List filters by column id, the status column included */
  filters: Record<string, ColumnFilter>;
  sort: { field: string; dir: 'asc' | 'desc' } | null;
  page: number;
  /** Rows picked in Browse, so the toast can sit above the selection dock */
  selectedCount: number;
  entry: { type: ContentType; id: number } | null;
  ruleId: string | null;
  sourceId: string | null;
  toast: Toast | null;
  set: (patch: Partial<UiState>) => void;
  setType: (type: ContentType) => void;
  openEntry: (type: ContentType, id: number) => void;
  notify: (message: string, undo?: boolean) => void;
}

let toastId = 0;

export const useUi = create<UiState>((set) => ({
  tab: 'browse',
  applied: -1,
  corrections: [],
  applyMs: 0,
  type: 'mob',
  filters: {},
  sort: null,
  page: 0,
  selectedCount: 0,
  entry: null,
  ruleId: null,
  sourceId: null,
  toast: null,
  set: (patch) => set(patch),
  setType: (type) => set({ type, filters: {}, page: 0, sort: null, entry: null }),
  openEntry: (type, id) => set({ tab: 'browse', type, entry: { type, id } }),
  notify: (message, undo = false) => set({ toast: { id: ++toastId, message, undo } }),
}));
