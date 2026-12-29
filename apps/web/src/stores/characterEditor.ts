import { create } from 'zustand';
import type { CharacterRecord } from '@/db/user';

interface CharacterEditorStore {
  /** `null` adds a new character; undefined means closed. */
  editing: CharacterRecord | null | undefined;
  openAdd: () => void;
  openEdit: (character: CharacterRecord) => void;
  close: () => void;
}

export const useCharacterEditor = create<CharacterEditorStore>((set) => ({
  editing: undefined,
  openAdd: () => set({ editing: null }),
  openEdit: (character) => set({ editing: character }),
  close: () => set({ editing: undefined }),
}));
