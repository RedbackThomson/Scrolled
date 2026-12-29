import { useEffect, useState } from 'react';
import { bytesToUrl } from '@/lib/blob';

// The URL is created inside the effect, never in render or useMemo: StrictMode
// runs effect cleanups once on mount, which would revoke a memoised URL that
// render keeps handing out.

/** An object URL for `bytes`, revoked when the bytes change or the component unmounts. */
export function useObjectUrl(bytes: Uint8Array | null | undefined, mime: string): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!bytes) {
      setUrl(null);
      return;
    }
    const next = bytesToUrl(bytes, mime);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [bytes, mime]);
  return url;
}

/** Object URLs for several byte arrays, keyed like `entries`; missing bytes get no URL. */
export function useObjectUrls(
  entries: readonly { key: string; bytes: Uint8Array | null | undefined }[],
  mime: string,
): Map<string, string> {
  const [urls, setUrls] = useState<Map<string, string>>(() => new Map());
  useEffect(() => {
    const next = new Map<string, string>();
    for (const e of entries) if (e.bytes) next.set(e.key, bytesToUrl(e.bytes, mime));
    setUrls(next);
    return () => {
      for (const u of next.values()) URL.revokeObjectURL(u);
    };
  }, [entries, mime]);
  return urls;
}
