import { createContext, useContext } from 'react';

export interface ChainProgressContextValue {
  done: ReadonlySet<number>;
  /** Member quest ids of the chains on screen. */
  members: Record<number, number[]>;
}

export const ChainProgressContext = createContext<ChainProgressContextValue | null>(null);

export function useChainProgressContext(): ChainProgressContextValue | null {
  return useContext(ChainProgressContext);
}
