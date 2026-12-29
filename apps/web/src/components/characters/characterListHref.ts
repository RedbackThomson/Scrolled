import type { ColumnFilter } from '@/db';
import { filtersToParams } from '@/components/data-table/filterParams';

/** A list page URL with these filters already applied. */
export function listHref(
  path: string,
  filters: Record<string, ColumnFilter>,
  extra: Record<string, string> = {},
): string {
  const specs = Object.entries(filters).map(([id, f]) => ({
    id,
    type:
      f.kind === 'enum'
        ? ('enum' as const)
        : f.kind === 'string'
          ? ('string' as const)
          : ('number' as const),
  }));
  const params = new URLSearchParams({ ...filtersToParams(filters, specs), ...extra });
  return `${path}?${params.toString()}`;
}
