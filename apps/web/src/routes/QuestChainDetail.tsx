import { QuestChainFacts } from '@/components/entity-display/QuestChainFacts';
import { lazy, Suspense, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeftFromLine,
  ArrowRightToLine,
  Copy,
  Eye,
  GitBranch,
  Layers,
  Network,
  ScrollText,
  Target,
} from 'lucide-react';
import { Button, cn, InfoRow, TickButton, useIsMobile } from '@scrolled/design';
import { DetailListSection } from '@/components/layout/DetailListSection';
import { DetailHeader } from '@/components/layout/DetailHeader';
import {
  DetailPageLayout,
  DetailPageError,
  DetailPageLoading,
  DetailPageNotFound,
  InfoSection,
} from '@/components/layout/DetailPageLayout';
import { QuestChainLink, QuestLink } from '@/components/entity-links';
import { CollectionBadgeStrip } from '@/components/collections';
import { useDetailPalette } from '@/components/command-palette/useDetailPalette';
import { usePageTitle } from '@/hooks/usePageTitle';
import type { CommandItem } from '@/components/command-palette/types';
import { getDbClient } from '@/db';
import type { QuestChainExternalEdgeWithName, QuestChainMemberWithName } from '@/db';
import { useShowEntityIds } from '@/stores/showEntityIds';
import { ChainProgress } from '@/components/characters/ChainProgress';
import { useQuestTicks, useStartableQuestIds, type QuestTicks } from '@/hooks/useQuestTicks';
const QuestChainGraphModal = lazy(() =>
  import('@/components/QuestChainGraph/QuestChainGraphModal').then((m) => ({
    default: m.QuestChainGraphModal,
  })),
);

export default function QuestChainDetail() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const client = useMemo(() => getDbClient(), []);
  const showIds = useShowEntityIds((s) => s.enabled);
  const [graphOpen, setGraphOpen] = useState(false);
  // When true, the list and graph hide optional quests entirely so only
  // the "must do" route to the final quest is visible. Default off so the
  // chain reads as complete out of the box.
  const [criticalOnly, setCriticalOnly] = useState(false);

  const chainQ = useQuery({
    queryKey: ['db', 'quest-chain', id],
    queryFn: () => client.getQuestChain(id),
    enabled: Number.isFinite(id),
  });

  const paletteItems = useMemo<CommandItem[]>(
    () => [
      {
        id: 'copy-chain-id',
        group: 'context',
        label: 'Copy chain ID',
        keywords: ['copy', 'id', 'clipboard'],
        icon: Copy,
        onSelect: () => navigator.clipboard.writeText(String(id)),
      },
      {
        id: 'view-chain-graph',
        group: 'context',
        label: 'View chain as graph',
        keywords: ['graph', 'visualise', 'visualize', 'diagram'],
        icon: Network,
        onSelect: () => setGraphOpen(true),
      },
    ],
    [id],
  );
  useDetailPalette({
    entity: 'questChain',
    id,
    name: chainQ.data?.chain.name,
    items: paletteItems,
  });
  usePageTitle(chainQ.data?.chain.name);
  const ticks = useQuestTicks();
  const memberIds = useMemo(
    () => (chainQ.data?.members ?? []).map((m) => m.questId),
    [chainQ.data],
  );
  const startable = useStartableQuestIds(memberIds);
  // The Info panel already lists these facts beside the header on wider screens.
  const isMobile = useIsMobile();

  if (chainQ.isLoading) return <DetailPageLoading entity="Quest Chain" id={id} />;
  if (chainQ.error) {
    return (
      <DetailPageError
        entity="Quest Chain"
        error={chainQ.error}
        onRetry={() => void chainQ.refetch()}
      />
    );
  }
  if (!chainQ.data) return <DetailPageNotFound entity="Quest Chain" id={id} />;

  const { chain, members, edges, externalEdges } = chainQ.data;
  const roots = members.filter((m) => m.isRoot);
  const criticalCount = members.filter((m) => m.isCritical).length;
  const optionalCount = members.length - criticalCount;
  const incomingExternal = externalEdges.filter((e) => e.direction === 'in');
  const outgoingExternal = externalEdges.filter((e) => e.direction === 'out');
  const internalNames = new Map(members.map((m) => [m.questId, m.questName]));

  // Level barriers for the aside's Requirements section.
  //   * Start = the lowest required_level across the chain's starting
  //     quests. Multi-root chains pick the easiest entry. Fully-cyclic
  //     chains have no real start, so we leave it null.
  //   * End = the required_level of the chain's final quest — same
  //     "lowest-id critical quest at max stage" rule that picks chains.id,
  //     so the value is stable across re-derivations.
  // Quests with no recorded required_level (NULL) are skipped in both
  // aggregates; a chain whose only data is NULL renders as "—".
  const requiredToStart =
    roots.length === 0
      ? null
      : roots
          .map((m) => m.questRequiredLevel)
          .filter((lv): lv is number => lv !== null && lv > 0)
          .reduce<number | null>((acc, lv) => (acc === null || lv < acc ? lv : acc), null);
  const finalQuest = members
    .filter((m) => m.isCritical && m.depth === chain.maxDepth)
    .sort((a, b) => a.questId - b.questId)[0];
  const requiredToEnd = finalQuest?.questRequiredLevel ?? null;

  // When the toggle is on, drop optional quests from both the list and the
  // graph. Persisted stages are preserved by construction (an optional
  // quest can never sit on a shorter path to the final, so removing it
  // never shrinks a critical quest's BFS distance), so we just filter the
  // existing rows — no recompute needed.
  const visibleMembers = criticalOnly ? members.filter((m) => m.isCritical) : members;
  const visibleEdges = criticalOnly
    ? edges.filter((e) => {
        const from = members.find((m) => m.questId === e.fromQuestId);
        const to = members.find((m) => m.questId === e.toQuestId);
        return from?.isCritical && to?.isCritical;
      })
    : edges;
  // External edges attach to the chain via their `internalQuestId`. With
  // critical-only on, drop any whose internal endpoint is being hidden so
  // the ghost nodes don't dangle.
  const visibleExternalEdges = criticalOnly
    ? externalEdges.filter((e) => members.find((m) => m.questId === e.internalQuestId)?.isCritical)
    : externalEdges;

  // Group visible members by depth. Within a depth, critical first, then
  // roots, then by name. Quests inside a cyclic SCC stay with their depth
  // bucket but render an inline "in cycle" badge.
  const byDepth = new Map<number, QuestChainMemberWithName[]>();
  for (const m of visibleMembers) {
    const arr = byDepth.get(m.depth);
    if (arr) arr.push(m);
    else byDepth.set(m.depth, [m]);
  }
  const depths = [...byDepth.keys()].sort((a, b) => a - b);

  const doneCount = members.filter((m) => ticks.done.has(m.questId)).length;
  // The first step, shallowest first, that the character can start now by the
  // home page's rules, so the two never disagree.
  const ordered = depths.flatMap((d) => byDepth.get(d)!);
  const nextStep = ticks.character ? (ordered.find((m) => startable.has(m.questId)) ?? null) : null;
  const firstOpen = ordered.find((m) => !ticks.done.has(m.questId)) ?? null;

  return (
    <DetailPageLayout
      maxWidth="max-w-5xl"
      header={
        <DetailHeader
          entity="questChain"
          id={chain.id}
          title={chain.name}
          size={96}
          subtitle={isMobile ? <QuestChainFacts chain={chain} /> : undefined}
          actions={
            <>
              {optionalCount > 0 && (
                <Button
                  variant="secondary"
                  size="sm"
                  icon={criticalOnly ? Eye : Target}
                  onClick={() => setCriticalOnly((v) => !v)}
                  className={cn(criticalOnly && 'border-primary')}
                  title={
                    criticalOnly
                      ? `Showing the critical path only (${criticalCount} of ${chain.size} quests). Click to show everything.`
                      : `Hide ${optionalCount} optional quest${optionalCount === 1 ? '' : 's'} and show only the critical path.`
                  }
                  aria-pressed={criticalOnly}
                >
                  {criticalOnly ? 'Show all' : 'Critical path'}
                </Button>
              )}
              <Button
                variant="secondary"
                size="sm"
                icon={Network}
                onClick={() => setGraphOpen(true)}
              >
                View graph
              </Button>
            </>
          }
        />
      }
      aside={
        <>
          <InfoSection title="Info">
            {showIds && <InfoRow label="ID" value={String(chain.id)} mono />}
            <InfoRow label="Quests" value={String(chain.size)} />
            <InfoRow label="Total Stages" value={String(chain.maxDepth)} />
            {optionalCount > 0 && (
              <>
                <InfoRow label="Critical" value={String(criticalCount)} />
                <InfoRow label="Optional" value={String(optionalCount)} />
              </>
            )}
            <InfoRow label="Loop" value={chain.hasCycles ? 'Yes' : 'No'} />
            {chain.cycleCount > 1 && <InfoRow label="Loops" value={String(chain.cycleCount)} />}
            {chain.parent && <InfoRow label="Area" value={chain.parent} />}
          </InfoSection>
          {(requiredToStart !== null || requiredToEnd !== null) && (
            <InfoSection title="Requirements">
              <InfoRow
                label="Required to start"
                value={requiredToStart !== null ? `Lvl ${requiredToStart}` : '—'}
              />
              <InfoRow
                label="Required to end"
                value={requiredToEnd !== null ? `Lvl ${requiredToEnd}` : '—'}
              />
            </InfoSection>
          )}
        </>
      }
    >
      <CollectionBadgeStrip entityType="questChain" entityId={chain.id} />

      {ticks.character && (
        <ChainProgress
          character={ticks.character}
          done={doneCount}
          total={members.length}
          next={nextStep && { id: nextStep.questId, name: nextStep.questName }}
          firstOpen={firstOpen && { id: firstOpen.questId, name: firstOpen.questName }}
        />
      )}

      {chain.rootCount > 1 && (
        <p className="text-muted-foreground text-sm">
          Multiple starting quests:{' '}
          {roots.map((r, i) => (
            <span key={r.questId}>
              <QuestLink id={r.questId} className="hover:underline">
                {r.questName}
              </QuestLink>
              {i < roots.length - 1 && ', '}
            </span>
          ))}
          .
        </p>
      )}

      {chain.hasCycles && (
        <p className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900/40 dark:bg-amber-900/20 dark:text-amber-100">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            This chain contains {chain.cycleCount > 1 ? `${chain.cycleCount} loops` : 'a loop'} —
            quests in the loop reference each other as prerequisites, so the chain may have no valid
            starting point.
          </span>
        </p>
      )}

      {incomingExternal.length > 0 && (
        <DetailListSection
          icon={ArrowLeftFromLine}
          title="Unlocked by"
          count={incomingExternal.length}
        >
          {incomingExternal.map((e) => (
            <ExternalEdgeRow
              key={`in-${e.internalQuestId}-${e.externalQuestId}`}
              edge={e}
              localQuestName={internalNames.get(e.internalQuestId) ?? `Quest ${e.internalQuestId}`}
            />
          ))}
        </DetailListSection>
      )}

      {depths.map((d) => {
        const group = byDepth.get(d)!;
        return (
          <DetailListSection key={d} icon={Layers} title={`Stage ${d}`} count={group.length}>
            {group.map((m) => (
              <MemberRow
                key={m.questId}
                member={m}
                isPrimaryRoot={m.questId === chain.representativeRootId}
                ticks={ticks}
                isNext={nextStep?.questId === m.questId}
              />
            ))}
          </DetailListSection>
        );
      })}

      {outgoingExternal.length > 0 && (
        <DetailListSection icon={ArrowRightToLine} title="Unlocks" count={outgoingExternal.length}>
          {outgoingExternal.map((e) => (
            <ExternalEdgeRow
              key={`out-${e.internalQuestId}-${e.externalQuestId}`}
              edge={e}
              localQuestName={internalNames.get(e.internalQuestId) ?? `Quest ${e.internalQuestId}`}
            />
          ))}
        </DetailListSection>
      )}

      {graphOpen ? (
        <Suspense fallback={null}>
          <QuestChainGraphModal
            open={graphOpen}
            onClose={() => setGraphOpen(false)}
            chain={chain}
            members={visibleMembers}
            edges={visibleEdges}
            externalEdges={visibleExternalEdges}
          />
        </Suspense>
      ) : null}
    </DetailPageLayout>
  );
}

function MemberRow({
  member,
  isPrimaryRoot,
  ticks,
  isNext,
}: {
  member: QuestChainMemberWithName;
  isPrimaryRoot: boolean;
  ticks: QuestTicks;
  isNext: boolean;
}) {
  const showIds = useShowEntityIds((s) => s.enabled);
  const optional = !member.isCritical;
  const done = ticks.done.has(member.questId);
  return (
    <li className="flex items-center">
      <QuestLink
        id={member.questId}
        className={cn(
          'hover:bg-accent flex min-w-0 flex-1 items-center gap-3 px-3 py-1.5 text-sm',
          optional && 'text-muted-foreground',
          done && 'text-muted-foreground line-through',
          isNext && 'font-bold text-[color:var(--accent-text)]',
        )}
      >
        <ScrollText
          className={cn('h-6 w-6 shrink-0', optional ? 'opacity-60' : 'text-muted-foreground')}
        />
        <span className={cn('min-w-0 flex-1 truncate', optional && 'italic')}>
          {member.questName}
        </span>
        {optional && (
          <span
            className="border-border text-muted-foreground shrink-0 rounded border px-1.5 py-0.5 text-[10px] uppercase tracking-wide"
            title="Skippable when racing toward the final quest"
          >
            Optional
          </span>
        )}
        {member.isRoot && (
          <span
            className="text-muted-foreground shrink-0 text-[10px] uppercase tracking-wide"
            title={
              isPrimaryRoot
                ? 'Primary starting quest for this chain'
                : 'A starting quest in this chain'
            }
          >
            {isPrimaryRoot ? 'Primary start' : 'Start'}
          </span>
        )}
        {member.sccId !== null && (
          <span className="inline-flex shrink-0 items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] text-amber-900 dark:bg-amber-900/30 dark:text-amber-200">
            <AlertTriangle className="h-3 w-3" />
            Loop {member.sccId}
          </span>
        )}
        {showIds && (
          <span className="text-muted-foreground shrink-0 font-mono text-xs">{member.questId}</span>
        )}
      </QuestLink>
      {ticks.character && (
        <span className="ml-auto shrink-0 pr-3">
          <TickButton
            size={24}
            checked={done}
            label={done ? `Mark ${member.questName} not done` : `Mark ${member.questName} done`}
            onChange={() => ticks.toggle(member.questId, member.questName)}
          />
        </span>
      )}
    </li>
  );
}

/**
 * One row in the "Unlocked by" / "Unlocks" sections.
 *
 * Two-line layout:
 *   - Top line is the *external* quest (the unfamiliar one) as a prominent
 *     `<QuestLink>`, with a chain badge on the right when the external
 *     quest is itself in a chain.
 *   - Bottom line is a muted description that ties the edge back to THIS
 *     chain: an explicit verb (`Unlocks` for incoming, `Unlocked by` for
 *     outgoing) plus a `<QuestLink>` to the local quest with a "in this
 *     chain" suffix, so it's never ambiguous which side is which.
 */
function ExternalEdgeRow({
  edge,
  localQuestName,
}: {
  edge: QuestChainExternalEdgeWithName;
  localQuestName: string;
}) {
  const showIds = useShowEntityIds((s) => s.enabled);
  const externalName = edge.externalQuestName ?? `Quest ${edge.externalQuestId}`;
  const verb = edge.direction === 'in' ? 'Unlocks' : 'Unlocked by';
  return (
    <li className="space-y-0.5 px-3 py-2 text-sm">
      <div className="flex items-center gap-2">
        <ScrollText className="text-muted-foreground h-5 w-5 shrink-0" />
        <QuestLink
          id={edge.externalQuestId}
          className="min-w-0 flex-1 truncate font-medium hover:underline"
        >
          {externalName}
        </QuestLink>
        {showIds && (
          <span className="text-muted-foreground shrink-0 font-mono text-xs">
            {edge.externalQuestId}
          </span>
        )}
        {edge.externalChainId !== null && (
          <span className="text-muted-foreground inline-flex shrink-0 items-center gap-1 text-xs">
            <GitBranch className="h-3 w-3" aria-hidden />
            <QuestChainLink id={edge.externalChainId} className="hover:underline">
              {edge.externalChainName ?? `Chain ${edge.externalChainId}`}
            </QuestChainLink>
          </span>
        )}
      </div>
      <p className="text-muted-foreground ml-7 text-xs">
        {verb}{' '}
        <QuestLink id={edge.internalQuestId} className="text-foreground italic hover:underline">
          {localQuestName}
        </QuestLink>{' '}
        in this chain
      </p>
    </li>
  );
}
