import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/react-query';

const db = {
  setShowHiddenContent: vi.fn(async () => {}),
  getContentRulesJson: vi.fn(async (): Promise<string | null> => null),
  applyContentRules: vi.fn(async () => ({ hidden: {}, corrections: [] })),
};
const store = { file: null as string | null, show: false };

vi.mock('@/db', () => ({ getDbClient: () => db }));
vi.mock('@/search', () => ({ invalidateSearchIndex: vi.fn() }));
vi.mock('@/config', () => ({ appConfig: { features: { enableUserImport: true } } }));
vi.mock('@/lib/contentRulesStore', () => ({
  loadShowHidden: async () => store.show,
  loadStoredRulesFile: async () => store.file,
  storeRulesFile: async (f: string | null) => void (store.file = f),
  storeShowHidden: async (s: boolean) => void (store.show = s),
}));

const { syncContentRules } = await import('./useContentRules');

describe('syncContentRules', () => {
  let qc: QueryClient;
  beforeEach(() => {
    vi.clearAllMocks();
    store.file = null;
    store.show = false;
    qc = new QueryClient();
    vi.spyOn(qc, 'invalidateQueries');
  });

  it('refreshes lists when the visitor shows hidden content, even with nothing to apply', async () => {
    store.show = true;
    await syncContentRules(qc);
    expect(db.setShowHiddenContent).toHaveBeenCalledWith(true);
    expect(qc.invalidateQueries).toHaveBeenCalled();
    expect(db.applyContentRules).not.toHaveBeenCalled();
  });

  it('leaves lists alone when nothing changed and hidden content stays hidden', async () => {
    await syncContentRules(qc);
    expect(db.setShowHiddenContent).toHaveBeenCalledWith(false);
    expect(qc.invalidateQueries).not.toHaveBeenCalled();
  });
});
