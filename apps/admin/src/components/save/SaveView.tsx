import { useQuery } from '@tanstack/react-query';
import { Save, TriangleAlert } from 'lucide-react';
import { Button, Callout, Chip, ListCard, StatTile } from '@scrolled/design';
import { CONTENT_TYPE_DEFS, CONTENT_TYPES, type ContentType } from '@scrolled/game-db/db/content';
import { getAdmin } from '@/lib/client';
import { plural } from '@/lib/text';
import { useApplied } from '@/lib/useApplied';
import { changeCount, useDraft } from '@/stores/draft';
import { useUi } from '@/stores/ui';
import { CorrectionList } from '@/components/save/CorrectionList';
import { SourceList } from '@/components/save/SourceList';
import { FileSide } from '@/components/save/FileSide';

function NameList({
  type,
  names,
  count,
}: {
  type: ContentType;
  names: { id: number; name: string }[];
  count: number;
}) {
  const openEntry = useUi((s) => s.openEntry);
  return (
    <>
      {names.slice(0, 6).map((n, i) => (
        <span key={n.id}>
          {i > 0 && ', '}
          <Button variant="link" size="inline" onClick={() => openEntry(type, n.id)}>
            {n.name}
          </Button>
        </span>
      ))}
      {count > 6 && ` and ${(count - 6).toLocaleString()} more`}
    </>
  );
}

export function SaveView() {
  const applied = useApplied();
  const file = useDraft((s) => s.file);
  const saved = useDraft((s) => s.saved);
  const markSaved = useDraft((s) => s.markSaved);
  const discard = useDraft((s) => s.discard);
  const notify = useUi((s) => s.notify);
  const diff = changeCount(saved, file);
  const summary = useQuery({
    queryKey: ['summary', applied, saved],
    queryFn: () => getAdmin().compare(saved, file),
    enabled: applied >= 0,
    placeholderData: (p) => p,
  });
  const s = summary.data;
  const newly = s?.changes.reduce((a, c) => a + c.newlyHidden.count, 0) ?? 0;
  const back = s?.changes.reduce((a, c) => a + c.back.count, 0) ?? 0;
  const deps = s?.dependents ?? [];
  const totals = new Map((s?.changes ?? []).map((c) => [c.type, c.hiddenTotal]));

  return (
    <>
      <div className="min-w-0 flex-1 overflow-auto px-6 py-5">
        <div className="flex flex-col gap-3">
          <h1 className="font-display text-2xl font-bold">{diff ? 'Review and save' : 'Saved'}</h1>
          <div className="grid grid-cols-3 gap-3">
            <StatTile label="will become hidden" value={newly.toLocaleString()} />
            <StatTile label="will come back" value={back.toLocaleString()} />
            <StatTile
              label="visible quests need a hidden quest"
              value={deps.length.toLocaleString()}
            />
          </div>
          {(s?.changes ?? [])
            .filter((c) => c.newlyHidden.count || c.back.count)
            .map((c) => (
              <ListCard key={c.type}>
                <div className="flex flex-col gap-1 px-4 py-3 text-[13px]">
                  <b>{CONTENT_TYPE_DEFS[c.type].label}</b>
                  {c.newlyHidden.count > 0 && (
                    <div>
                      Become hidden:{' '}
                      <NameList
                        type={c.type}
                        names={c.newlyHidden.sample}
                        count={c.newlyHidden.count}
                      />
                    </div>
                  )}
                  {c.back.count > 0 && (
                    <div>
                      Come back:{' '}
                      <NameList type={c.type} names={c.back.sample} count={c.back.count} />
                    </div>
                  )}
                </div>
              </ListCard>
            ))}
          {deps.length > 0 && (
            <Callout tone="warn" icon={TriangleAlert}>
              <b>
                {plural(deps.length, 'visible quest')} need{deps.length === 1 ? 's' : ''} a hidden
                quest.
              </b>{' '}
              They stay visible with a warning.{' '}
              <NameList type="quest" names={deps} count={deps.length} />
            </Callout>
          )}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-muted-foreground text-xs font-semibold">Hidden after saving</span>
            {CONTENT_TYPES.map((k) => (
              <Chip key={k} size="sm">
                {plural(totals.get(k) ?? 0, CONTENT_TYPE_DEFS[k].one, CONTENT_TYPE_DEFS[k].many)}
              </Chip>
            ))}
          </div>
          <div className="flex gap-2">
            <Button
              icon={Save}
              disabled={!diff}
              onClick={() => {
                markSaved();
                notify('Saved in this browser. Export the rules file to share it.');
              }}
            >
              Save
            </Button>
            <Button
              variant="secondary"
              disabled={!diff}
              onClick={() => {
                discard();
                notify('Discarded your changes', true);
              }}
            >
              Discard changes
            </Button>
          </div>
          <CorrectionList />
          <SourceList />
        </div>
      </div>
      <FileSide />
    </>
  );
}
