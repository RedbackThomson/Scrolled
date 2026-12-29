import { get, set } from 'idb-keyval';

const KEY = 'scrolled-admin:dataset-name';

export async function loadDatasetName(): Promise<string | null> {
  return (await get<string>(KEY)) ?? null;
}

export async function storeDatasetName(name: string): Promise<void> {
  await set(KEY, name);
}
