# CLAUDE.md

Guidance that applies to every change in this repository. Source of truth for product scope is `docs/mapleroyals_wiki_clone_requirements.md`; source of truth for technical decisions is `docs/technical_requirements.md`. If this file disagrees with either, those win — update this file.

When you add an entity type, a route, or a user-facing feature, follow `docs/command_palette_extension_guide.md` so the command palette grows with the app. Palette wiring is part of the feature, not a follow-up. The palette's own spec is `docs/command_palette_requirements.md`.

**Any time you write or touch user-visible copy** (UI strings, page descriptions, empty states, confirmations, error messages, button labels), follow `docs/writing_conventions.md`. That doc is the source of truth for tone, vocabulary, and — most importantly — the absolute prohibition on referencing trademarked or copyrighted properties (MapleStory, Nexon, MapleRoyals, MapleLegends, etc.) in shipped strings.

## Core tenets

Four principles motivate the hard and architectural rules below. They're philosophical, not procedural — the tie-breakers when no specific rule covers a decision. If a change would weaken one of these, that's a signal to stop and reconsider.

1. **Open source first.** The project is open from day one — permissively licensed, developed in the open, and free to fork. It's a community tool, not a proprietary product. Nothing essential may live behind private data, assets, or credentials; what's published is the whole thing.
2. **Self-hostable.** Anyone can run their own instance, on their own infrastructure, with no dependency on us. There is no privileged central server the app needs to function, no account to create, no service to pay for. Whatever the canonical deployment can do, a self-hoster can do too.
3. **Nothing proprietary.** We ship our own code and nothing else — no game data, assets, or third-party content in the project, and no trademarked names or branding in what users see. The app is a generic tool that reads a file format; the user brings their own content and owns the rights to it.
4. **Support offline mode.** The app belongs to the user and runs on their device. Their data stays with them — it is never required to leave the machine — and the app keeps working without a network connection. Connectivity may enhance the experience, but it is never a precondition for using it.

## Hard rules

1. **Never commit proprietary game data.** No `.wz`, no extracted `.img`, no PNG sprites or icons, no JSON snapshots derived from MapleStory/MapleRoyals files, no pre-generated databases. This applies to test fixtures and CI too. Tests use synthetic raw-tree fixtures only.
2. **Local-first. No network calls for parsing or data.** Parsing, extraction, storage, and search run entirely in the user's browser. No remote services participate, no user files are uploaded, no remote logging. The only exception is anonymous pageview analytics on the canonical hosted deployment — see §2.7 of `docs/technical_requirements.md`. That carve-out is opt-out, ad-blocker-friendly, host-gated so forks don't inherit it, and tracks no entity IDs, file contents, or user identifiers.
3. **No proprietary branding.** Don't use MapleStory or Nexon names/logos as if affiliated. Nominative references in docs are fine; visual branding is not.
4. **All commands run inside the nix flake dev shell.** Node, pnpm, and the rest of the toolchain are only guaranteed to exist there. Wrap every shell invocation as `nix develop -c <command>` (e.g. `nix develop -c pnpm install`, `nix develop -c pnpm typecheck`). Don't assume `node` / `pnpm` are on PATH outside the shell, and don't suggest commands the user would have to run bare.

## Architectural rules

4. **Respect the layer boundary.** Canonical spec: [`docs/data_boundaries.md`](docs/data_boundaries.md) — which package owns which domain and who may import whom. In short: the **write path** is `@scrolled/wz` → `@scrolled/extractor` (parser → extractors → builder) → `@scrolled/game-db` (storage); the **read path** is `@scrolled/game-db` (queries, types, domain decoders, server profiles) → the web app. The web app depends on the read contract for everything it displays and on the write path (`@scrolled/extractor`) **only** from the extraction layer (`workers/`, `hooks/extraction/`, `parser/`, `components/wizard/`). Display/read code (`components/`, `routes/`, `lib/`, `search/`) must not import the extractor — lint enforces this. The parser must not know about React or SQLite. This boundary is what makes a future Tauri/local-server backend a swap, not a rewrite. **Translation of game data lives in `@scrolled/game-db/domain`, never the web app** — any code→term mapping (element letters, status codes, stat short-codes, job ids) is a domain decoder; the web app owns presentation (wording, layout, links) but imports the vocabulary. See the "Game-data vocabulary lives in the domain layer" section of [`docs/data_boundaries.md`](docs/data_boundaries.md) before adding a label map or `switch` over WZ codes in `apps/web`.
5. **Heavy work runs in a Worker.** WZ parsing and SQLite live in Workers, addressed via `comlink`. The main thread doesn't block on parsing or queries.
6. **Validate at the parser/domain boundary.** Use Zod schemas where raw parsed data becomes typed domain records. Don't propagate untyped tree shapes into the UI.

## Stack — committed choices

Don't switch these without updating `docs/technical_requirements.md` first.

- Vite + React 18 + TypeScript (strict), pnpm workspaces
- React Router v6, Tailwind CSS v3, shadcn/ui, Lucide
- TanStack Query (async cache) + Zustand (UI state). **No Redux.**
- `@tybys/wz` for WZ parsing, `comlink` for Worker RPC
- `@sqlite.org/sqlite-wasm` with OPFS (IndexedDB fallback)
- MiniSearch for search, `idb-keyval` for small KV, Zod for validation
- Vitest for tests
- Storybook 8 for the `@scrolled/design` component library (`packages/design`)

## Design language

- Standard wiki patterns — sidebar with nested nav, top search bar, Cmd/Ctrl+K palette, MediaWiki-style infobox detail pages. Don't reinvent.
- Light + dark via Tailwind `class` strategy, using the `@scrolled/design` tokens (sky-washed light, twilight-navy dark), no game branding.
- Desktop-first, accessible (WCAG AA), keyboard navigable.

## Component library (`@scrolled/design`)

`packages/design` is the single source of UI building blocks for every app in the repo. The goal is one look, built once: a new page should be assembled from existing components, not restyled from scratch with its own classes.

- **You MUST look in the package first.** Before building any interface element, check `packages/design/src/components/**` (and its Storybook) and use what is there. If something close exists, extend it with a prop or variant instead of making another version.
- **Missing reusable pieces MUST be added to the package.** Any reusable element the package lacks goes in `packages/design`, with a story, never inside an app, even when only one place needs it today. That covers generic UI such as buttons, chips, tiles, cards, panels, rows, overlays, form controls and empty, error or loading states.
- **No hand-styled raw controls in apps.** Don't style a raw `select`, `input`, `button` or similar in an app when the package has, or should have, a component for it.
- **Only feature pieces stay in an app.** Compositions tied to app data or to one feature (they know about the database, routing or stores) go in `apps/<app>/src/components/<concern>/`, and are built from design package components.
- **Every design component has a story.** Adding or changing a component in `packages/design` includes its Storybook story in `packages/design/stories/<Group>/`, covering its main variants. Stories must build (`nix develop -c pnpm --filter @scrolled/design exec storybook build`).
- **Style with tokens, not values.** Colours, radii, shadows, fonts and easing come from the token CSS and the Tailwind preset (`--surface-*`, `--accent`, `--text-*`, `shadow-rim`, `ease-spring`, `font-display`, …), not raw hex or one-off values. Dark tooltip-style surfaces set `data-surface="tooltip"` so tokens re-point.
- **Motion goes through the motion layer.** Use the keyframes, utilities and Tailwind `animate-*` names from `tokens/motion.css` and the preset; they honour the Interface motion setting and `prefers-reduced-motion`. JS-driven motion checks `usePrefersMotion` / `useMotionPrefs`. Name the CSS property for arbitrary timings (`[transition-duration:520ms]`, `[animation-delay:90ms]`): `duration-[…]` and `delay-[…]` are ambiguous with `tailwindcss-animate` and Tailwind silently drops them.
- **Interactive pieces are real controls.** Use buttons and links, not clickable `div`s, and give them the shared focus ring (`.sc-focus-ring`, or the accent-glow ring on `Button`).

## Coding standards

- Strict TS. `any` only at FFI boundaries, with a justification comment.
- Path alias: a single `@/*` → `apps/web/src/*` (tsconfig + vite). Every top-level `src/` dir is therefore importable as `@/<dir>`; the list below is the source layout, not separate aliases.
- Game-data domains live in **packages**, not the web app — see [`docs/data_boundaries.md`](docs/data_boundaries.md). WZ parsing + extraction (`@scrolled/extractor`: `parser/`, `extractors/`, `builder/`), and the storage/read contract (`@scrolled/game-db`: `db/` schema/migrations/queries/types, `domain/` decoders, `serverProfiles/`, versioning, `.scrolled-backup`). When decoding new WZ structures, the reverse-engineering reference sources are in [`docs/format_sources.md`](docs/format_sources.md).
- Source layout under `apps/web/src/` — the app drives extraction and reads/displays data; put a file where its kind belongs:
  - `workers/` comlink worker entries · `parser/` worker pool/client to the extractor · `db/` comlink client to game-db, plus `db/user/` the app's own user DB (collections, pinned searches, prefs) · `search/` MiniSearch index over read data
  - `analytics/` §2.7 gated telemetry · `config/` build/deploy config · `mcp/` MCP bridge + read-only tools
  - `lib/` pure framework-agnostic UI utils/codecs
  - `hooks/` shared React hooks (`hooks/extraction/` drives the ingestion pipeline; `hooks/dataset/` install/update) · `stores/` Zustand client state
  - `routes/` page components · `components/` UI grouped by concern (`ui/`, `layout/`, `common/`, `entity-display/`, `entity-links/`, `data/`, `collections/`, `command-palette/`, `data-table/`, `wizard/`, `home/`, `MapViewer/`)
- Named exports by default; one default export per route component.
- Tests colocated as `*.test.ts`.
- Comments only for non-obvious _why_. Don't describe _what_ the code does.
- No backwards-compatibility shims, no speculative abstractions, no error handling for cases that can't occur.

## Data integrity — schema vs. data revisions

The library is a derived cache of the user's game files, guarded by two
independent versions. Know which one a change needs. Mechanics: `DEVELOPMENT.md`
→ "Schema and data versioning".

- **Schema version** (`_migrations`, `@scrolled/game-db` → `db/migrations.ts`): the SQL shape. Add a
  migration for any DDL change. Forward-only — append, never edit or reorder.
- **Data revision** (`@scrolled/game-db` → `db/dataVersion.ts`): the extracted-data contract. Bump it
  when extraction output changes (new extraction-fed column, reinterpreted field,
  changed extractor); a migration changes the shape, the bump refills the rows.

Two ways to bump, and prefer breaking:

- **Breaking** (the data changes): raise **both** constants. The cache is
  discarded and refilled rather than reinterpreted, so old rows needn't survive.
- **Additive** (old data still renders): raise `CURRENT_DATA_REVISION` only. The
  migration hits populated tables, so new columns must tolerate existing rows
  (nullable or `NOT NULL DEFAULT`) — the only case a nullable backfill belongs.

Either way, **write the migration as if the tables already hold rows** — the
destructive reset isn't guaranteed to have emptied them (it skips additive bumps,
imports, and re-runs). SQLite rejects `ADD COLUMN … NOT NULL` without a `DEFAULT`
on a non-empty table and bricks `open()`, so every `NOT NULL` column you add must
carry a `DEFAULT` (`… NOT NULL DEFAULT ''`); extraction overwrites it next run.

Don't bump revisions for UI-only or extraction-independent schema changes.

## When in doubt

- Reach for the boring, conventional option.
- Check `docs/technical_requirements.md` before introducing a new library or pattern.
- If a change would require touching more than one layer, name the boundary you're crossing and why.
