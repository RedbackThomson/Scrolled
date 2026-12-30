import { readDataset } from '@scrolled/dataset-core';
import { evaluateDatasetImport } from '@scrolled/game-db/db';
import type { ColumnFilter } from '@scrolled/list-filters';
import type { Sqlite } from '@scrolled/game-db/db/sqlite';
import { DbApi } from '@scrolled/game-db/db/queries';
import { MIGRATIONS } from '@scrolled/game-db/db/migrations';
import {
  CONTENT_FIELDS,
  CONTENT_TYPES,
  ContentWorkbench,
  parseRulesFile,
  type BrowseQuery,
  type ContentRule,
  type ContentType,
  type PasteKind,
  type RulesFile,
} from '@scrolled/game-db/db/content';

/** Everything the admin app asks of its dataset. The worker exposes it; tests call it directly. */
export function createAdminApi(sql: Sqlite) {
  const db = new DbApi(sql);
  const wb = new ContentWorkbench(sql);
  let opened: Promise<void> | null = null;

  function ensureOpen(): Promise<void> {
    opened ??= db.open().then(() => db.setShowHiddenContent(true));
    return opened;
  }

  const api = {
    async status() {
      await ensureOpen();
      const s = await db.status();
      const expected = new Map(MIGRATIONS.map((m) => [m.version, m.name]));
      // A preview build may have numbered its migrations differently; such a
      // database is missing changes and has to be opened again from its file.
      const mismatched = sql
        .selectObjects<{ version: number; name: string }>('SELECT version, name FROM _migrations')
        .some((r) => expected.has(Number(r.version)) && expected.get(Number(r.version)) !== r.name);
      return {
        mismatched,
        counts: s.counts,
        dataRevision: s.dataRevision,
        schemaVersion: s.schemaVersion,
        backend: s.backend,
      };
    },

    /** Open a .scrolled-dataset with the same importer the website uses. */
    async openDataset(bytes: Uint8Array) {
      await ensureOpen();
      const { manifest, game } = await readDataset(bytes);
      const decision = evaluateDatasetImport(manifest);
      if (decision.blocked)
        throw new Error(
          decision.reason ?? 'This dataset doesn’t work with this version of Scrolled.',
        );
      await db.importBytes(game);
      await db.setShowHiddenContent(true);
      return api.status();
    },

    async setDraft(file: RulesFile) {
      await ensureOpen();
      return wb.setDraft(file);
    },

    async browse(q: BrowseQuery) {
      await ensureOpen();
      return wb.browse(q);
    },

    async countMany(
      type: ContentType,
      sets: Record<string, ColumnFilter>[],
      status?: BrowseQuery['status'],
    ) {
      await ensureOpen();
      return wb.countMany(type, sets, status);
    },

    async histogram(
      type: ContentType,
      fieldId: string,
      filters: Record<string, ColumnFilter>,
      status?: BrowseQuery['status'],
    ) {
      await ensureOpen();
      return wb.histogram(type, fieldId, filters, 14, status);
    },

    async choiceValues(type: ContentType) {
      await ensureOpen();
      return Object.fromEntries(
        CONTENT_FIELDS[type]
          .filter((f) => f.choices)
          .map((f) => [f.id, wb.choiceValues(type, f.id)]),
      );
    },

    async editValues(type: ContentType, ids: number[], fieldId: string) {
      await ensureOpen();
      return wb.editValues(type, ids, fieldId);
    },

    async editChoices(type: ContentType, fieldId: string) {
      await ensureOpen();
      return wb.editChoices(type, fieldId);
    },

    async browseIds(q: BrowseQuery) {
      await ensureOpen();
      return wb.browseIds(q);
    },

    async ruleView(
      rule: Pick<ContentRule, 'type' | 'match' | 'conditions' | 'action'>,
      opts: { search?: string; onlyIds?: number[]; limit?: number },
    ) {
      await ensureOpen();
      return wb.ruleView(rule, opts);
    },

    async entry(type: ContentType, id: number) {
      await ensureOpen();
      return wb.entry(type, id);
    },

    async search(type: ContentType, q: string, limit?: number) {
      await ensureOpen();
      return wb.search(type, q, limit);
    },

    async names(type: ContentType, ids: number[]) {
      await ensureOpen();
      return wb.names(type, ids);
    },

    async compare(saved: RulesFile, draft: RulesFile) {
      await ensureOpen();
      return wb.compare(saved, draft);
    },

    async dependents() {
      await ensureOpen();
      return wb.dependentsOfHidden();
    },

    /** Every entry the current draft hides, with who hid it. */
    async hiddenList() {
      await ensureOpen();
      return CONTENT_TYPES.flatMap((type) =>
        wb.names(type, wb.browseIds({ type, status: 'hidden' })).map((e) => {
          const d = wb.decision(type, e.id);
          return {
            type,
            id: e.id,
            name: e.name,
            by: d.by === 'choice' ? 'you' : d.by === 'hideRule' ? d.rules.join(' ') : '',
          };
        }),
      );
    },

    async resolveRows(kind: PasteKind, text: string) {
      await ensureOpen();
      return wb.resolveRows(kind, text);
    },

    /** Validate a rules file in the worker so a hostile file never touches the UI thread. */
    async parse(text: string) {
      return parseRulesFile(text);
    },
  };
  return api;
}

export type AdminApi = ReturnType<typeof createAdminApi>;
