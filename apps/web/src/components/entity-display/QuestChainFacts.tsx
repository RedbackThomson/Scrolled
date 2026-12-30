import { Folder } from 'lucide-react';
import { Chip, cn } from '@scrolled/design';

interface ChainShape {
  size: number;
  maxDepth: number;
  rootCount: number;
  hasCycles: boolean;
  parent: string | null;
}

/** A quest chain's size, stages, starts and area, each in its own spaced slot. */
export function QuestChainFacts({ chain, className }: { chain: ChainShape; className?: string }) {
  return (
    <span className={cn('inline-flex flex-wrap items-center gap-x-3 gap-y-1', className)}>
      <span>{chain.size} quests</span>
      <span>{chain.maxDepth} stages</span>
      {chain.rootCount > 1 && <span>{chain.rootCount} starts</span>}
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
