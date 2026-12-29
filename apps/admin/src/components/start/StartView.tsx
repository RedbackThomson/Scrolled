import { useRef, useState } from 'react';
import { Database, FolderOpen } from 'lucide-react';
import { Button, EmptyState, HopLoader } from '@scrolled/design';
import { getAdmin } from '@/lib/client';
import { storeDatasetName } from '@/lib/datasetLabel';

export function StartView({ outdated, onOpened }: { outdated: boolean; onOpened: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const open = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      await getAdmin().openDataset(new Uint8Array(await file.arrayBuffer()));
      await storeDatasetName(file.name.replace(/\.scrolled-dataset$/, ''));
      onOpened();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Couldn’t open this dataset.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid h-full place-items-center p-6">
      <EmptyState
        icon={Database}
        hue={235}
        title={outdated ? 'Open a newer dataset' : 'Open a dataset to review'}
        body={
          <>
            {outdated && (
              <span className="mb-2 block">
                The dataset open here was made for an older version of Scrolled. Your draft is kept.
              </span>
            )}
            Choose a <span className="font-mono">.scrolled-dataset</span> file. It opens with the
            same importer as the website and stays on this computer. Nothing is hidden until you
            choose to hide it.
            {error && <span className="text-destructive mt-2 block">{error}</span>}
          </>
        }
        actions={
          busy ? (
            <HopLoader />
          ) : (
            <Button variant="primary" icon={FolderOpen} onClick={() => input.current?.click()}>
              Open a dataset
            </Button>
          )
        }
      />
      <input
        ref={input}
        type="file"
        accept=".scrolled-dataset,application/gzip"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void open(f);
        }}
      />
    </div>
  );
}
