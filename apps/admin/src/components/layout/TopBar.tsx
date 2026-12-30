import { useQuery } from '@tanstack/react-query';
import {
  FileText,
  ListFilter,
  Moon,
  Redo2,
  Save,
  Search,
  Sun,
  Undo2,
  Sparkles,
} from 'lucide-react';
import { Chip, IconButton, Logo, Segmented, useTheme } from '@scrolled/design';
import { getAdmin } from '@/lib/client';
import { loadDatasetName } from '@/lib/datasetLabel';
import { changeCount, useDraft } from '@/stores/draft';
import { useUi, type Tab } from '@/stores/ui';

export function TopBar() {
  const tab = useUi((s) => s.tab);
  const setUi = useUi((s) => s.set);
  const file = useDraft((s) => s.file);
  const saved = useDraft((s) => s.saved);
  const canUndo = useDraft((s) => s.past.length > 0);
  const canRedo = useDraft((s) => s.future.length > 0);
  const { theme, toggle } = useTheme();
  const status = useQuery({ queryKey: ['status'], queryFn: () => getAdmin().status() });
  const datasetName = useQuery({ queryKey: ['dataset-name'], queryFn: loadDatasetName });
  const changes = changeCount(saved, file);
  const rulesOn = file.rules.filter((r) => r.enabled).length;

  return (
    <header className="bg-sidebar border-border flex h-[56px] flex-none items-center gap-3 border-b-2 px-3">
      <span className="mr-2">
        <Logo size={28} wordmark />
      </span>
      <Segmented
        value={tab}
        onChange={(v) => setUi({ tab: v as Tab })}
        options={[
          { value: 'browse', label: 'Browse', icon: Search },
          {
            value: 'rules',
            label: 'Rules',
            icon: ListFilter,
            badge: rulesOn ? `${rulesOn} on` : undefined,
          },
          {
            value: 'sources',
            label: 'Sources',
            icon: Sparkles,
            badge: file.sources?.length || undefined,
          },
          { value: 'save', label: 'Save', icon: Save, badge: changes || undefined },
        ]}
      />
      <span className="flex-1" />
      <IconButton
        icon={Undo2}
        label="Undo"
        variant="secondary"
        disabled={!canUndo}
        onClick={() => useDraft.getState().undo()}
      />
      <IconButton
        icon={Redo2}
        label="Redo"
        variant="secondary"
        disabled={!canRedo}
        onClick={() => useDraft.getState().redo()}
      />
      <Chip icon={FileText} size="md" onClick={() => setUi({ tab: 'save' })}>
        {file.name}
        {changes ? ' · draft' : ''}
      </Chip>
      <Chip size="md">
        {datasetName.data ?? 'Dataset'} · revision {status.data?.dataRevision ?? '…'}
      </Chip>
      <IconButton
        icon={theme === 'dark' ? Sun : Moon}
        label={theme === 'dark' ? 'Light theme' : 'Dark theme'}
        variant="secondary"
        onClick={toggle}
      />
    </header>
  );
}
