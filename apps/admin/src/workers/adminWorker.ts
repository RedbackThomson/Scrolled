/// <reference lib="WebWorker" />
import * as Comlink from 'comlink';
import { Sqlite } from '@scrolled/game-db/db/sqlite';
import { createAdminApi } from '@/workers/adminApi';

const sql = new Sqlite({
  // The pool keys files by absolute path; a bare name opens a different, empty file after import.
  opfsFilename: '/scrolled-admin-game.sqlite3',
  poolName: 'scrolled-admin-pool',
  logTag: 'admin',
});

Comlink.expose(createAdminApi(sql));
