import { create } from 'zustand';
import type {
  Condition,
  ConditionGroup,
  ContentType,
  CorrectionResult,
} from '@scrolled/game-db/db/content';

export type Tab = 'browse' | 'rules' | 'save';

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
  search: string;
  filters: (Condition | ConditionGroup)[];
  status: 'all' | 'visible' | 'hidden';
  sort: { field: string; dir: 'asc' | 'desc' } | null;
  page: number;
  selected: Set<number>;
  entry: { type: ContentType; id: number } | null;
  ruleId: string | null;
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
  search: '',
  filters: [],
  status: 'all',
  sort: null,
  page: 0,
  selected: new Set(),
  entry: null,
  ruleId: null,
  toast: null,
  set: (patch) => set(patch),
  setType: (type) =>
    set({ type, search: '', filters: [], page: 0, selected: new Set(), sort: null, entry: null }),
  openEntry: (type, id) => set({ tab: 'browse', type, entry: { type, id } }),
  notify: (message, undo = false) => set({ toast: { id: ++toastId, message, undo } }),
}));
