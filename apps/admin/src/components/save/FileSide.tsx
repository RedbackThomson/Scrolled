import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, GitCompare, Plus } from 'lucide-react';
import { Button, Callout, DropZone, TextArea, TextField } from '@scrolled/design';
import { emptyRulesFile, serializeRulesFile, type RulesFile } from '@scrolled/game-db/db/content';
import { getAdmin } from '@/lib/client';
import { loadDatasetName } from '@/lib/datasetLabel';
import { csvCell, downloadText, safeFileName } from '@/lib/download';
import { useDraft } from '@/stores/draft';
import { useUi } from '@/stores/ui';
import { CompareBox } from '@/components/save/CompareBox';

async function readPicked(input: HTMLInputElement): Promise<{ name: string; text: string } | null> {
  const f = input.files?.[0];
  input.value = '';
  if (!f) return null;
  return { name: f.name, text: await f.text() };
}

export function FileSide() {
  const file = useDraft((s) => s.file);
  const change = useDraft((s) => s.change);
  const load = useDraft((s) => s.load);
  const notify = useUi((s) => s.notify);
  const status = useQuery({ queryKey: ['status'], queryFn: () => getAdmin().status() });
  const dataset = useQuery({ queryKey: ['dataset-name'], queryFn: loadDatasetName });
  const [opening, setOpening] = useState(false);
  const [openError, setOpenError] = useState<string | null>(null);
  const compareRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [comparing, setComparing] = useState<{ name: string; file: RulesFile } | null>(null);
  const datasetName = dataset.data ?? 'this dataset';
  const revision = status.data?.dataRevision;

  const parse = async (picked: { name: string; text: string }) => {
    try {
      setError(null);
      return await getAdmin().parse(picked.text);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'This file couldn’t be read.');
      return null;
    }
  };

  const openFile = async (f: File) => {
    setOpening(true);
    setOpenError(null);
    try {
      const parsed = await getAdmin().parse(await f.text());
      load(parsed);
      notify(`Opened ${f.name}`, true);
    } catch (e) {
      setOpenError(e instanceof Error ? e.message : 'This file couldn’t be read.');
    } finally {
      setOpening(false);
    }
  };

  const exportFile = () => {
    const out: RulesFile = {
      ...file,
      reviewedAgainst: { dataset: datasetName, ...(revision != null ? { revision } : {}) },
    };
    downloadText(`${safeFileName(file.name)}.scrolled-rules`, serializeRulesFile(out));
    notify(`Exported ${safeFileName(file.name)}.scrolled-rules`);
  };

  const exportHidden = async () => {
    const rows = await getAdmin().hiddenList();
    const ruleName = (id: string) => file.rules.find((r) => r.id === id)?.name ?? id;
    const lines = [
      ['type', 'id', 'name', 'hidden by'].join(','),
      ...rows.map((r) =>
        [
          r.type,
          r.id,
          r.name,
          r.by === 'you' ? 'your choice' : r.by.split(' ').map(ruleName).join('; '),
        ]
          .map(csvCell)
          .join(','),
      ),
    ];
    downloadText(`${safeFileName(file.name)}-hidden.csv`, `${lines.join('\n')}\n`, 'text/csv');
    notify(`Exported the list of ${rows.length.toLocaleString()} hidden entries`);
  };

  return (
    <aside className="border-muted flex w-[340px] flex-none flex-col gap-5 overflow-auto border-l-[1.5px] p-5">
      <section className="flex flex-col gap-3">
        <TextField
          label="File name"
          value={file.name}
          onChange={(e) => change((f) => ({ ...f, name: e.target.value }), 'file-name')}
        />
        <TextField
          label="Owner"
          placeholder="Your name"
          value={file.owner ?? ''}
          onChange={(e) =>
            change((f) => ({ ...f, owner: e.target.value || undefined }), 'file-owner')
          }
        />
        <TextArea
          label="Notes"
          placeholder="Anything the next person should know"
          value={file.notes ?? ''}
          onChange={(e) =>
            change((f) => ({ ...f, notes: e.target.value || undefined }), 'file-notes')
          }
        />
        <div className="text-muted-foreground text-xs">
          Reviewed against {datasetName}
          {revision != null ? `, revision ${revision}` : ''}.
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button variant="secondary" icon={Download} onClick={exportFile}>
            Export rules file
          </Button>
          <Button variant="ghost" icon={Download} onClick={() => void exportHidden()}>
            Hidden list
          </Button>
        </div>
        <div className="text-muted-foreground text-xs">
          To hand over, set the new owner, export, and send them the file.
        </div>
      </section>

      <section className="flex flex-col items-start gap-1.5">
        <div className="text-xs font-bold">Other files</div>
        <DropZone
          size="sm"
          className="self-stretch"
          extensions={['.scrolled-rules', '.json']}
          accept=".scrolled-rules,.json,application/json"
          kind="a .scrolled-rules file"
          title="Open a rules file"
          hint="Drop a .scrolled-rules file here, or choose one. You can undo it."
          buttonLabel="Open a rules file…"
          status={opening ? 'busy' : 'idle'}
          error={openError}
          onFiles={(files) => void openFile(files[0]!)}
        />
        <Button variant="ghost" icon={GitCompare} onClick={() => compareRef.current?.click()}>
          Compare with another rules file…
        </Button>
        <Button
          variant="ghost"
          icon={Plus}
          onClick={() => {
            load(emptyRulesFile());
            notify('Started a fresh rules file', true);
          }}
        >
          Start fresh
        </Button>
        <input
          ref={compareRef}
          type="file"
          accept=".scrolled-rules,.json,application/json"
          className="hidden"
          onChange={async (e) => {
            const picked = await readPicked(e.currentTarget);
            const parsed = picked && (await parse(picked));
            if (parsed) setComparing({ name: picked.name, file: parsed });
          }}
        />
        {error && (
          <Callout tone="danger" className="self-stretch">
            {error}
          </Callout>
        )}
      </section>
      {comparing && (
        <CompareBox
          key={comparing.name}
          fileName={comparing.name}
          theirs={comparing.file}
          onClose={() => setComparing(null)}
        />
      )}
    </aside>
  );
}
