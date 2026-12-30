import { useRef, useState } from 'react';
import { FileCheck2, Loader2, Trash2, Upload } from 'lucide-react';
import { Button, Chip, FactList, Switch } from '@scrolled/design';
import type { ApplyReport } from '@scrolled/game-db/db/content';
import { useSettingsSection } from '@/components/settings/useSettingsSection';
import { SettingsCard, SettingsSection } from '@/components/settings/SettingsSection';
import { useContentRulesSettings } from '@/hooks/useContentRules';
import { acceptForDesktop } from '@/lib/filePickerAccept';

function count(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString()} ${n === 1 ? one : many}`;
}

/** What loading the file did, one fact per chip so none of them run together. */
function Summary({ report }: { report: ApplyReport }) {
  const hidden = Object.values(report.hidden).reduce((a, b) => a + b, 0);
  const drifted = report.corrections.filter(
    (c) => c.status === 'changed' || c.status === 'missing',
  ).length;
  const skipped = report.corrections.filter((c) => c.status === 'invalid');
  return (
    <div className="flex w-full flex-col gap-1.5">
      <div className="flex flex-wrap gap-1.5">
        <Chip size="sm">{hidden.toLocaleString()} hidden</Chip>
        <Chip size="sm">{count(report.corrections.length, 'correction')}</Chip>
        {drifted > 0 && (
          <Chip size="sm" tone="gold">
            {drifted.toLocaleString()} no longer match the game files
          </Chip>
        )}
      </div>
      {report.sources.missing > 0 && (
        <p className="text-muted-foreground text-xs">
          Skipped {count(report.sources.missing, 'shop or source row')} naming something this
          dataset doesn’t have.
        </p>
      )}
      {skipped.length > 0 && (
        <p className="text-muted-foreground text-xs">
          Skipped {count(skipped.length, 'correction')} whose value doesn’t fit, such as:{' '}
          {skipped[0]!.reason}.
        </p>
      )}
    </div>
  );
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
            <FactList
              style={{ marginTop: 6, maxWidth: 320, fontSize: 12 }}
              rows={[
                ...(file.owner ? [{ label: 'By', value: file.owner }] : []),
                { label: 'Rules on', value: file.rules.filter((r) => r.enabled).length },
                { label: 'Single choices', value: file.choices.length },
                { label: 'Corrections', value: file.corrections.length },
                ...(file.shops?.length ? [{ label: 'Shop items', value: file.shops.length }] : []),
                ...(file.sources?.length
                  ? [{ label: 'Named sources', value: file.sources.length }]
                  : []),
              ]}
            />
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
          {report && !load.isPending && <Summary report={report} />}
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
