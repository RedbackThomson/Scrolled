import { useCallback } from 'react';
import { JOB_NAMES_FALLBACK } from '@scrolled/game-db/domain/jobs';
import { useJobsMap } from '@/hooks/useJobs';

/**
 * Names a character's class from the installed dataset, falling back to the
 * built-in names. Null when the dataset has no such class, which happens after
 * switching to a dataset that numbers classes differently.
 */
export function useClassName(): (jobId: number | null) => string | null {
  const jobs = useJobsMap();
  return useCallback(
    (jobId) => {
      if (jobId == null) return null;
      if (jobs.size > 0) return jobs.get(jobId) ?? null;
      return JOB_NAMES_FALLBACK[jobId] ?? null;
    },
    [jobs],
  );
}
