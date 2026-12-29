import { useUi } from '@/stores/ui';

/** The draft version the worker has applied; every draft-dependent query keys on it. */
export function useApplied(): number {
  return useUi((s) => s.applied);
}
