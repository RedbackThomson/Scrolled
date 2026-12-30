import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { HopLoader, Toast, useFileDropGuard } from '@scrolled/design';
import { evaluateDataState } from '@scrolled/game-db/db';
import { getAdmin } from '@/lib/client';
import { useDraft } from '@/stores/draft';
import { useUi } from '@/stores/ui';
import { TopBar } from '@/components/layout/TopBar';
import { StartView } from '@/components/start/StartView';
import { SourcesView } from '@/components/sources/SourcesView';
import { BrowseView } from '@/components/browse/BrowseView';
import { RulesView } from '@/components/rules/RulesView';
import { SaveView } from '@/components/save/SaveView';

/** Push every draft change to the worker, which applies it to the dataset. */
function useApplyDraft(enabled: boolean) {
  const version = useDraft((s) => s.version);
  const hydrated = useDraft((s) => s.hydrated);
  const setUi = useUi((s) => s.set);
  useEffect(() => {
    if (!enabled || !hydrated) return;
    let stale = false;
    const file = useDraft.getState().file;
    void getAdmin()
      .setDraft(file)
      .then((r) => {
        if (!stale) setUi({ applied: version, corrections: r.corrections, applyMs: r.ms });
      });
    return () => {
      stale = true;
    };
  }, [enabled, hydrated, version, setUi]);
}

function useUndoKeys() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z') return;
      const el = document.activeElement;
      if (
        el instanceof HTMLInputElement ||
        el instanceof HTMLTextAreaElement ||
        el instanceof HTMLSelectElement
      )
        return;
      e.preventDefault();
      if (e.shiftKey) useDraft.getState().redo();
      else useDraft.getState().undo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

export function App() {
  const qc = useQueryClient();
  const status = useQuery({ queryKey: ['status'], queryFn: () => getAdmin().status() });
  const filled = (status.data?.counts.quests ?? 0) + (status.data?.counts.mobs ?? 0) > 0;
  const outdated =
    filled &&
    (evaluateDataState(status.data?.dataRevision ?? 0) === 'reinitialize-required' ||
      !!status.data?.mismatched);
  const hasData = filled && !outdated;
  const tab = useUi((s) => s.tab);
  const toast = useUi((s) => s.toast);
  const docked = useUi((s) => s.selectedCount > 0 && s.tab === 'browse');
  const setUi = useUi((s) => s.set);
  const hydrate = useDraft((s) => s.hydrate);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);
  useApplyDraft(hasData);
  useUndoKeys();
  useFileDropGuard();

  if (status.isLoading) {
    return (
      <div className="grid h-full place-items-center">
        <HopLoader />
      </div>
    );
  }
  if (!hasData)
    return (
      <StartView
        reason={status.data?.mismatched ? 'reopen' : outdated ? 'outdated' : undefined}
        onOpened={() => void qc.invalidateQueries()}
      />
    );

  return (
    <div className="flex h-full min-w-[1060px] flex-col overflow-hidden">
      <TopBar />
      <main className="flex min-h-0 flex-1">
        {tab === 'browse' && <BrowseView />}
        {tab === 'rules' && <RulesView />}
        {tab === 'sources' && <SourcesView />}
        {tab === 'save' && <SaveView />}
      </main>
      {toast && (
        <div
          className={`pointer-events-none fixed inset-x-0 z-50 flex justify-center ${docked ? 'bottom-[92px]' : 'bottom-5'}`}
        >
          <div className="pointer-events-auto">
            <Toast
              key={toast.id}
              action={toast.undo ? 'Undo' : undefined}
              onAction={() => {
                useDraft.getState().undo();
                setUi({ toast: null });
              }}
              onExpire={() => setUi({ toast: null })}
            >
              {toast.message}
            </Toast>
          </div>
        </div>
      )}
    </div>
  );
}
