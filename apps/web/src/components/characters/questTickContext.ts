import { createContext, useContext } from 'react';
import type { QuestTicks } from '@/hooks/useQuestTicks';

export interface QuestTickContextValue extends QuestTicks {
  /** Direct finish-first prerequisites of the quests on screen. */
  prerequisites: Record<number, number[]>;
}

export const QuestTickContext = createContext<QuestTickContextValue | null>(null);

export function useQuestTickContext(): QuestTickContextValue | null {
  return useContext(QuestTickContext);
}
