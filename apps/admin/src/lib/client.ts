import * as Comlink from 'comlink';
import type { AdminApi } from '@/workers/adminWorker';

let client: Comlink.Remote<AdminApi> | null = null;

export function getAdmin(): Comlink.Remote<AdminApi> {
  client ??= Comlink.wrap<AdminApi>(
    new Worker(new URL('../workers/adminWorker.ts', import.meta.url), {
      type: 'module',
      name: 'scrolled-admin-db',
    }),
  );
  return client;
}
