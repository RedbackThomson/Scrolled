import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { ColumnFilter } from '@scrolled/list-filters';
import type { ContentType } from '@scrolled/game-db/db/content';
import { getAdmin } from '@/lib/client';
import { splitStatus } from '@/lib/browseFilters';
import { useApplied } from '@/lib/useApplied';

/** Rows each filter set would leave, for the panels and suggestions. */
export function useBrowseCounts(type: ContentType, sets: readonly Record<string, ColumnFilter>[]) {
  const applied = useApplied();
  return useQuery({
    queryKey: ['browse-counts', applied, type, sets],
    queryFn: () =>
      Promise.all(
        sets.map((s) => {
          const { status, content } = splitStatus(s);
          return getAdmin()
            .countMany(type, [content], status)
            .then((r) => r[0]!);
        }),
      ),
    enabled: applied >= 0 && sets.length > 0,
    placeholderData: keepPreviousData,
  });
}
