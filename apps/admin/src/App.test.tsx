import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Sqlite } from '@scrolled/game-db/db/sqlite';
import {
  emptyRulesFile,
  parseRulesFile,
  serializeRulesFile,
  type RulesFile,
} from '@scrolled/game-db/db/content';
import { CURRENT_DATA_REVISION } from '@scrolled/game-db/db';
import { createAdminApi, type AdminApi } from '@/workers/adminApi';
import { useDraft } from '@/stores/draft';
import { useUi } from '@/stores/ui';
import { App } from '@/App';

// Browser storage isn't in jsdom; the draft only needs to live for the test.
const idb = vi.hoisted(() => new Map<string, unknown>());
vi.mock('idb-keyval', () => ({
  get: async (k: string) => idb.get(k),
  set: async (k: string, v: unknown) => void idb.set(k, v),
}));

let api: AdminApi;
vi.mock('@/lib/client', () => ({ getAdmin: () => api }));

async function makeApi({
  filled = true,
  revision = CURRENT_DATA_REVISION,
  ledger,
}: { filled?: boolean; revision?: number; ledger?: [number, string] } = {}): Promise<AdminApi> {
  const sql = new Sqlite({ logTag: 'admin-ui-test' });
  const next = createAdminApi(sql);
  await next.status();
  sql.exec(`INSERT OR REPLACE INTO app_meta (key, value) VALUES ('data_revision', ?)`, [
    String(revision),
  ]);
  if (ledger) sql.exec('UPDATE _migrations SET name = ? WHERE version = ?', [ledger[1], ledger[0]]);
  if (!filled) return next;
  sql.exec(`INSERT INTO mobs (id, name, level, hp, exp, is_boss, source_path) VALUES
    (500, 'Snail', 1, 8, 3, 0, 's'), (502, 'Test Dummy', 1, 1, 0, 0, 's')`);
  sql.exec(`INSERT INTO maps (id, name, source_path) VALUES (100, 'Field', 's')`);
  sql.exec(`INSERT INTO map_mobs (map_id, mob_id, count) VALUES (100, 500, 4)`);
  sql.exec(`INSERT INTO quests (id, name, source_path) VALUES (10, 'First Steps', 's')`);
  sql.exec(
    `INSERT INTO npcs (id, name, source_path, placeholder_name) VALUES (1, 'Shopkeeper', 's', 0)`,
  );
  sql.exec(`INSERT INTO items (id, name, source_path, string_path, cash, trade_block,
    account_sharable, only_one, quest_item, time_limited, expire_on_logout, pickup_block,
    not_sale, drop_block, trade_available)
    VALUES (4000000, 'Snail Shell', 's', 's', 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0)`);
  return next;
}

function renderApp() {
  const qc = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <App />
    </QueryClientProvider>,
  );
}

async function openEntry(name: string) {
  fireEvent.click(await screen.findByRole('button', { name: `Open ${name}` }));
  const heading = await screen.findByRole('heading', { name });
  return heading.closest('aside')!;
}

async function openMob(name: string) {
  fireEvent.click(await screen.findByRole('button', { name: `Open ${name}` }));
  const heading = await screen.findByRole('heading', { name });
  return heading.closest('aside')!;
}

/** The status cell of a mob's row in the Browse table. */
function rowStatus(name: string) {
  const row = screen
    .getAllByText(name)
    .find((el) => el.closest('tr'))!
    .closest('tr')!;
  return within(row);
}

describe('admin app', () => {
  beforeAll(() => {
    // Tab switches lose the entry panel; keep tests on Mobs from the start.
    useUi.getState().setType('mob');
  });

  afterEach(() => {
    // Whatever a test built must still be a file the website can load.
    expect(() => parseRulesFile(serializeRulesFile(useDraft.getState().file))).not.toThrow();
  });

  beforeEach(async () => {
    idb.clear();
    api = await makeApi();
    useDraft.setState({
      file: emptyRulesFile(),
      saved: emptyRulesFile(),
      past: [],
      future: [],
      version: 1,
      hydrated: true,
    });
    useUi.setState({
      tab: 'browse',
      type: 'mob',
      filters: {},
      entry: null,
      applied: -1,
    });
  });

  it('hides an entry and undoes it', async () => {
    renderApp();
    const panel = await openMob('Test Dummy');
    fireEvent.click(within(panel).getByRole('button', { name: 'Hide it' }));
    await waitFor(() =>
      expect(rowStatus('Test Dummy').getByText('Hidden by you')).toBeInTheDocument(),
    );
    expect(useDraft.getState().file.choices).toEqual([
      { type: 'mob', id: 502, name: 'Test Dummy', decision: 'hide' },
    ]);
    fireEvent.click(screen.getAllByRole('button', { name: 'Undo' })[0]!);
    await waitFor(() => expect(rowStatus('Test Dummy').getByText('Visible')).toBeInTheDocument());
    expect(useDraft.getState().file.choices).toEqual([]);
  });

  it('turns the current filters into a rule', async () => {
    renderApp();
    fireEvent.change(await screen.findByRole('combobox', { name: 'Filter by name' }), {
      target: { value: 'dummy' },
    });
    fireEvent.click(await screen.findByRole('button', { name: /Always hide mobs like this/ }));
    await screen.findByDisplayValue('Hide mobs like this');
    const rule = useDraft.getState().file.rules[0]!;
    expect(rule).toMatchObject({
      action: 'hide',
      type: 'mob',
      enabled: true,
      conditions: [{ field: 'name', op: 'contains', value: 'dummy' }],
    });
    expect(await screen.findByText(/It hides 1 mob\./)).toBeInTheDocument();
  });

  it('builds rule conditions with the filter panels', async () => {
    renderApp();
    fireEvent.change(await screen.findByRole('combobox', { name: 'Filter by name' }), {
      target: { value: 'dummy' },
    });
    fireEvent.click(await screen.findByRole('button', { name: /Always hide mobs like this/ }));
    await screen.findByDisplayValue('Hide mobs like this');
    fireEvent.click(screen.getByRole('button', { name: 'Add a condition' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Boss' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add a condition' });
    fireEvent.click(within(dialog).getByRole('radio', { name: /^Is not a boss/ }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Apply' }));
    await waitFor(() =>
      expect(useDraft.getState().file.rules[0]!.conditions).toEqual([
        { field: 'name', op: 'contains', value: 'dummy' },
        { field: 'boss', op: 'no' },
      ]),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Remove Name' }));
    await waitFor(() =>
      expect(useDraft.getState().file.rules[0]!.conditions).toEqual([{ field: 'boss', op: 'no' }]),
    );
  });

  it('adds a correction and reverts it', async () => {
    renderApp();
    const panel = await openMob('Snail');
    fireEvent.click(within(panel).getByRole('button', { name: /^1$/ }));
    const editor = within(panel).getByRole('group', { name: 'Edit Level' });
    fireEvent.change(within(editor).getByRole('textbox', { name: 'Level' }), {
      target: { value: '5' },
    });
    fireEvent.click(within(editor).getByRole('button', { name: 'Save' }));
    await within(panel).findByText('was 1');
    expect(useDraft.getState().file.corrections).toMatchObject([
      { kind: 'value', type: 'mob', entity: { id: 500 }, field: 'level', from: 1, to: 5 },
    ]);
    await waitFor(() => expect(rowStatus('Snail').getByText('5')).toBeInTheDocument());
    fireEvent.click(within(panel).getByRole('button', { name: 'Revert' }));
    await waitFor(() => expect(useDraft.getState().file.corrections).toEqual([]));
    await waitFor(() => expect(within(panel).queryByText('was 1')).not.toBeInTheDocument());
  });

  it('marks a mob as a boss and clears its HP, telling none from zero', async () => {
    renderApp();
    const panel = await openMob('Snail');
    const boss = within(panel).getByText('Boss').parentElement!;
    fireEvent.click(within(boss).getByRole('button', { name: /No/ }));
    fireEvent.click(within(panel).getByRole('switch', { name: 'Boss' }));
    fireEvent.click(within(panel).getByRole('button', { name: 'Save' }));
    await within(panel).findByText('was No');
    const hp = within(panel).getByText('HP').parentElement!;
    fireEvent.click(within(hp).getAllByRole('button')[0]!);
    fireEvent.click(within(panel).getByRole('button', { name: 'Clear' }));
    fireEvent.click(within(panel).getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(useDraft.getState().file.corrections).toMatchObject([
        { field: 'boss', from: 0, to: 1 },
        { field: 'hp', to: null },
      ]),
    );
    expect(await within(hp).findByText('None')).toBeInTheDocument();
  });

  it('sets one field on several mobs as a single step to undo', async () => {
    renderApp();
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Snail' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Test Dummy' }));
    fireEvent.click(screen.getByRole('button', { name: 'Edit a field…' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('option', { name: 'EXP' }));
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'EXP' }), {
      target: { value: '0' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Set on 2 mobs' }));
    await waitFor(() =>
      expect(useDraft.getState().file.corrections).toMatchObject([
        { entity: { id: 500 }, field: 'exp', from: 3, to: 0 },
      ]),
    );
    // The dummy already had 0 EXP, so only the snail changes.
    expect(useDraft.getState().past).toHaveLength(1);
    act(() => useDraft.getState().undo());
    expect(useDraft.getState().file.corrections).toEqual([]);
  });

  it('adds an item to an NPC’s shop and prices it', async () => {
    renderApp();
    act(() => useUi.getState().setType('npc'));
    const panel = await openEntry('Shopkeeper');
    fireEvent.click(within(panel).getByRole('button', { name: 'Add an item' }));
    fireEvent.change(await screen.findByPlaceholderText(/Search items/), {
      target: { value: 'Shell' },
    });
    fireEvent.click(await screen.findByRole('option', { name: /Snail Shell/ }));
    fireEvent.change(await within(panel).findByRole('textbox', { name: 'Price in mesos' }), {
      target: { value: '1,200' },
    });
    fireEvent.click(within(panel).getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(useDraft.getState().file.shops).toMatchObject([
        { npc: { id: 1 }, item: { id: 4000000 }, price: { mesos: 1200 } },
      ]),
    );
    expect(await within(panel).findByText('1,200 mesos')).toBeInTheDocument();
    act(() => useUi.getState().setType('mob'));
  });

  it('names a source and pastes the items it gives', async () => {
    renderApp();
    fireEvent.click(await screen.findByRole('button', { name: /^Sources/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'New source' }));
    fireEvent.change(await screen.findByRole('textbox', { name: 'Source name' }), {
      target: { value: 'Holiday box' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Paste items' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Pasted table' }), {
      target: { value: 'Snail Shell\t2.5%\nNo Such Thing' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Check' }));
    fireEvent.click(await within(dialog).findByRole('button', { name: 'Add 1 item' }));
    await waitFor(() =>
      expect(useDraft.getState().file.sources).toMatchObject([
        { name: 'Holiday box', items: [{ item: { id: 4000000 }, chance: 2.5 }] },
      ]),
    );
  });

  it('exports a rules file and opens it again', async () => {
    const draft: RulesFile = {
      ...emptyRulesFile('Test rules'),
      owner: 'Tester',
      notes: 'Hand-over notes',
      choices: [
        { type: 'mob', id: 502, name: 'Test Dummy', decision: 'hide', note: 'Never spawns' },
      ],
      rules: [
        {
          id: 'r1',
          name: 'Quests named First',
          enabled: true,
          action: 'hide',
          type: 'quest',
          match: 'all',
          conditions: [{ field: 'name', op: 'startsWith', value: 'First' }],
        },
      ],
      corrections: [
        {
          id: 'c1',
          kind: 'value',
          type: 'mob',
          entity: { id: 500, name: 'Snail' },
          field: 'level',
          from: 1,
          to: 2,
        },
      ],
    };
    useDraft.setState({ file: draft, saved: draft, version: 2 });
    let exported: Blob | null = null;
    URL.createObjectURL = vi.fn((b: Blob) => ((exported = b), 'blob:test'));
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    renderApp();
    useUi.setState({ tab: 'save' });
    fireEvent.click(await screen.findByRole('button', { name: 'Export rules file' }));
    expect(click).toHaveBeenCalled();
    const text = await exported!.text();
    const parsed = parseRulesFile(text);
    expect(parsed).toMatchObject({ ...draft, reviewedAgainst: { dataset: 'this dataset' } });

    fireEvent.click(screen.getByRole('button', { name: 'Start fresh' }));
    await waitFor(() => expect(useDraft.getState().file.choices).toEqual([]));

    const input = document.querySelector<HTMLInputElement>('input[type=file]')!;
    const file = new File([text], 'Test-rules.scrolled-rules', { type: 'application/json' });
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => expect(useDraft.getState().file.name).toBe('Test rules'));
    const reopened = useDraft.getState().file;
    expect(reopened.choices).toEqual(draft.choices);
    expect(reopened.rules).toEqual(draft.rules);
    expect(reopened.corrections).toEqual(draft.corrections);
    expect(reopened.notes).toBe('Hand-over notes');
    expect(await screen.findByText(/Opened Test-rules\.scrolled-rules/)).toBeInTheDocument();
    click.mockRestore();
  });

  it('says what to drop instead of a wrong file, several files or a folder', async () => {
    api = await makeApi({ filled: false });
    renderApp();
    const zone = (await screen.findByText('Open a dataset to review')).closest('[data-dropzone]')!;
    const drop = (files: File[], folder = false) =>
      fireEvent.drop(zone, {
        dataTransfer: {
          files,
          types: ['Files'],
          items: files.map(() => ({ webkitGetAsEntry: () => ({ isDirectory: folder }) })),
        },
      });
    drop([new File(['x'], 'notes.txt')]);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '“notes.txt” can’t be opened here. Use a .scrolled-dataset file.',
    );
    drop([new File(['x'], 'a.scrolled-dataset'), new File(['x'], 'b.scrolled-dataset')]);
    expect(screen.getByRole('alert')).toHaveTextContent('That’s 2 files.');
    drop([new File([''], 'datasets')], true);
    expect(screen.getByRole('alert')).toHaveTextContent('That’s a folder.');
  });

  it('asks for a newer dataset when the open one is too old', async () => {
    api = await makeApi({ revision: 1 });
    renderApp();
    expect(await screen.findByText('Open a newer dataset')).toBeInTheDocument();
    expect(screen.getByText(/Your draft is kept/)).toBeInTheDocument();
  });

  it('asks to open the dataset again when an earlier build numbered its changes differently', async () => {
    api = await makeApi({ ledger: [43, 'content rules from a preview build'] });
    renderApp();
    expect(await screen.findByText('Open your dataset again')).toBeInTheDocument();
  });

  it('opens a rules file dropped on the Save page, and undoes it', async () => {
    renderApp();
    useUi.setState({ tab: 'save' });
    const zone = (await screen.findByText('Open a rules file')).closest('[data-dropzone]')!;
    const text = JSON.stringify({ ...emptyRulesFile('Dropped rules'), notes: 'From a drop' });
    fireEvent.drop(zone, {
      dataTransfer: {
        files: [new File([text], 'dropped.scrolled-rules')],
        types: ['Files'],
        items: [],
      },
    });
    await waitFor(() => expect(useDraft.getState().file.name).toBe('Dropped rules'));
    expect(useDraft.getState().file.notes).toBe('From a drop');
    // The toast's Undo, the same one choosing a file offers.
    await screen.findByText('Opened dropped.scrolled-rules');
    const undos = screen.getAllByRole('button', { name: 'Undo' });
    fireEvent.click(undos[undos.length - 1]!);
    await waitFor(() => expect(useDraft.getState().file.name).toBe('Untitled rules'));
  });
});
