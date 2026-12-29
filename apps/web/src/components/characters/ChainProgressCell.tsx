import { ProgressBar } from '@scrolled/design';
import { useChainProgressContext } from './chainProgressContext';

export function ChainProgressCell({ chainId }: { chainId: number }) {
  const ctx = useChainProgressContext();
  const members = ctx?.members[chainId];
  if (!ctx || !members) return null;
  const done = members.filter((id) => ctx.done.has(id)).length;
  return <ProgressBar value={done} max={members.length} label={`${done}/${members.length}`} />;
}
