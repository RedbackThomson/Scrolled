import { useState } from 'react';
import { Database } from 'lucide-react';
import { DropZone } from '@scrolled/design';
import { getAdmin } from '@/lib/client';
import { storeDatasetName } from '@/lib/datasetLabel';

export function StartView({
  reason,
  onOpened,
}: {
  /** Why a dataset that is already open can't be used */
  reason?: 'outdated' | 'reopen';
  onOpened: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const open = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      await getAdmin().openDataset(new Uint8Array(await file.arrayBuffer()));
      await storeDatasetName(file.name.replace(/\.scrolled-dataset$/i, ''));
      onOpened();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Couldn’t open this dataset.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <DropZone
      area
      extensions={['.scrolled-dataset']}
      accept=".scrolled-dataset,application/gzip"
      kind="a .scrolled-dataset file"
      icon={Database}
      title={
        reason === 'outdated'
          ? 'Open a newer dataset'
          : reason === 'reopen'
            ? 'Open your dataset again'
            : 'Open a dataset to review'
      }
      hint={
        <>
          {reason === 'outdated' && (
            <span className="mb-1.5 block">
              The dataset open here was made for an older version of Scrolled. Your draft is kept.
            </span>
          )}
          {reason === 'reopen' && (
            <span className="mb-1.5 block">
              This version of the review app stores the dataset differently. Open the same file
              again to carry on. Your draft is kept.
            </span>
          )}
          Drop a <span className="font-mono">.scrolled-dataset</span> file here, or choose one. It
          opens with the same importer as the website and stays on this computer. Nothing is hidden
          until you choose to hide it.
        </>
      }
      buttonLabel="Open a dataset"
      status={busy ? 'busy' : 'idle'}
      busyLabel="Opening the dataset"
      error={error}
      onFiles={(files) => void open(files[0]!)}
    />
  );
}
