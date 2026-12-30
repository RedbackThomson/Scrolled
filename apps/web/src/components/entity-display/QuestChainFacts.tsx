import { Folder } from 'lucide-react';
import { Chip, cn } from '@scrolled/design';

interface ChainShape {
  size: number;
  maxDepth: number;
  rootCount: number;
  hasCycles: boolean;
  parent: string | null;
}

/** A quest chain's size and shape as a phrase, with its area and any loop set apart. */
export function QuestChainFacts({ chain, className }: { chain: ChainShape; className?: string }) {
  return (
    <span className={cn('inline-flex flex-wrap items-center gap-x-3 gap-y-1', className)}>
      <span>
        {chain.size} quests in {chain.maxDepth} {chain.maxDepth === 1 ? 'stage' : 'stages'}
        {chain.rootCount > 1 && ` with ${chain.rootCount} starting quests`}
      </span>
      {chain.parent && (
        <span className="inline-flex items-center gap-1">
          <Folder aria-label="Area" className="h-3 w-3 shrink-0" />
          {chain.parent}
        </span>
      )}
      {chain.hasCycles && <Chip>Contains a loop</Chip>}
    </span>
  );
}
