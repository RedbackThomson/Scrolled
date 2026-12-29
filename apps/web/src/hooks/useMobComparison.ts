import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  DEFAULT_MOB_COMPARISON_METRIC,
  isMobComparisonMetric,
  type MobComparisonMetric,
} from '@scrolled/game-db/domain/mobComparison';
import { getDbClient } from '@/db';

/** The comparison metric picked in the URL (`&metric=`); the default is left out of the URL. */
export function useComparisonMetric() {
  const [params, setParams] = useSearchParams();
  const raw = params.get('metric');
  const metric: MobComparisonMetric = isMobComparisonMetric(raw)
    ? raw
    : DEFAULT_MOB_COMPARISON_METRIC;
  const setMetric = (next: MobComparisonMetric) => {
    setParams(
      (cur) => {
        const out = new URLSearchParams(cur);
        if (next === DEFAULT_MOB_COMPARISON_METRIC) out.delete('metric');
        else out.set('metric', next);
        return out;
      },
      { replace: true },
    );
  };
  return [metric, setMetric] as const;
}

export function useMobComparison(mobId: number) {
  const client = useMemo(() => getDbClient(), []);
  const [metric] = useComparisonMetric();
  return useQuery({
    queryKey: ['db', 'mob', mobId, 'comparison', metric],
    queryFn: () => client.getMobComparison(mobId, metric),
    enabled: Number.isFinite(mobId),
  });
}
