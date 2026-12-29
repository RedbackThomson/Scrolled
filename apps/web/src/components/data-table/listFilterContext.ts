import { createContext, useContext } from 'react';
import type { FilterContext } from '@/db';

/** What a list's filters need beyond its columns, e.g. the active character's finished quests. */
export const ListFilterContext = createContext<FilterContext | undefined>(undefined);

export function useListFilterContext(): FilterContext | undefined {
  return useContext(ListFilterContext);
}
