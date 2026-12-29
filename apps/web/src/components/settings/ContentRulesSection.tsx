import { useRef, useState } from 'react';
import { FileCheck2, Loader2, Trash2, Upload } from 'lucide-react';
import { Button, Switch } from '@scrolled/design';
import type { ApplyReport } from '@scrolled/game-db/db/content';
import { useSettingsSection } from '@/components/settings/useSettingsSection';
import { SettingsCard, SettingsSection } from '@/components/settings/SettingsSection';
import { useContentRulesSettings } from '@/hooks/useContentRules';
import { acceptForDesktop } from '@/lib/filePickerAccept';

function count(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString()} ${n === 1 ? one : many}`;
}

function summary(report: ApplyReport): string {
  const hidden = Object.values(report.hidden).reduce((a, b) => a + b, 0);
  const flagged = report.corrections.filter(
    (c) => c.status === 'changed' || c.status === 'missing',
  ).length;
  const parts = [
    `${hidden.toLocaleString()} hidden`,
    count(report.corrections.length, 'correction'),
  ];
  if (flagged) parts.push(`${flagged} no longer match the game files`);
  return parts.join(' · ');
}

export function ContentRulesSection() {
  const sectionProps = useSettingsSection('content-rules');
  const { state, load, remove, setShowHidden } = useContentRulesSettings();
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const file = state.data?.file ?? null;
  const busy = load.isPending || remove.isPending;
  const report = load.data;

  const onPicked = async (f: File) => {
    setError(null);
    try {
      await load.mutateAsync(await f.text());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Couldn’t read this rules file.');
    }
  };

  return (
    <SettingsSection {...sectionProps} icon={FileCheck2} title="Content rules">
      <SettingsCard gap={0}>
        <h3 className="text-sm font-semibold">Rules file</h3>
        <p className="text-muted-foreground mt-1 text-xs">
          A rules file from a dataset’s author hides entries that aren’t in their game and corrects
          details the game files get wrong. It stays on this device.
        </p>
        {file && (
          <div className="mt-3 text-sm">
            <div className="font-semibold">{file.name}</div>
            <div className="text-muted-foreground text-xs">
              {file.owner ? `${file.owner} · ` : ''}
              {count(file.rules.filter((r) => r.enabled).length, 'rule')} on ·{' '}
              {count(file.choices.length, 'single choice', 'single choices')} ·{' '}
              {count(file.corrections.length, 'correction')}
            </div>
            {file.notes && <p className="text-muted-foreground mt-1 text-xs">{file.notes}</p>}
          </div>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={busy}
            onClick={() => input.current?.click()}
          >
            {load.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Upload className="h-4 w-4" />
            )}
            {file ? 'Replace rules file' : 'Load a rules file'}
          </Button>
          {file && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => remove.mutate()}
            >
              <Trash2 className="h-4 w-4" />
              Remove
            </Button>
          )}
          <input
            ref={input}
            type="file"
            accept={acceptForDesktop('.scrolled-rules,.json,application/json')}
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void onPicked(f);
            }}
          />
          {report && !load.isPending && (
            <span className="text-muted-foreground text-xs">{summary(report)}</span>
          )}
          {error && <span className="text-destructive text-xs">{error}</span>}
        </div>
      </SettingsCard>
      <SettingsCard gap={0}>
        <Switch
          label="Show hidden content"
          description="See everything in the game files, including entries the rules hide."
          checked={state.data?.showHidden ?? false}
          onChange={(v) => void setShowHidden(v)}
        />
      </SettingsCard>
    </SettingsSection>
  );
}
