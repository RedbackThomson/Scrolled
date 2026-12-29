// The visitor's own rules file and their "show hidden" choice. Both stay on
// this device: a rules file can be large, and it belongs to the game data the
// visitor imported rather than to their synced account.
import { del, get, set } from 'idb-keyval';

const FILE_KEY = 'scrolled:content-rules-file';
const SHOW_KEY = 'scrolled:content-rules-show-hidden';

export async function loadStoredRulesFile(): Promise<string | null> {
  return (await get<string>(FILE_KEY)) ?? null;
}

export async function storeRulesFile(json: string | null): Promise<void> {
  if (json === null) await del(FILE_KEY);
  else await set(FILE_KEY, json);
}

export async function loadShowHidden(): Promise<boolean> {
  return (await get<boolean>(SHOW_KEY)) ?? false;
}

export async function storeShowHidden(show: boolean): Promise<void> {
  await set(SHOW_KEY, show);
}
