import { useJobsMap } from '@/hooks/useJobs';
import { useShowEntityIds } from '@/stores/showEntityIds';

const VISIBLE = 6;

/** The jobs allowed to start a quest. Long lists are shortened, with the full list in a tooltip. */
export function QuestJobList({ jobIds }: { jobIds: readonly number[] }) {
  const jobs = useJobsMap();
  const showIds = useShowEntityIds((s) => s.enabled);
  const labels = jobIds.map((id) => {
    const name = jobs.get(id);
    if (!name) return `Job ${id}`;
    return showIds ? `${name} (${id})` : name;
  });
  const shown = labels.slice(0, VISIBLE).join(', ');
  const hidden = labels.length - VISIBLE;
  if (hidden <= 0) return <span>{shown}</span>;
  return (
    <span title={labels.join(', ')}>
      {shown} and {hidden} more
    </span>
  );
}
