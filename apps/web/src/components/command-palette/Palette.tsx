import { CommandDialog, CommandEmpty, CommandInput, CommandList, Kbd } from '@scrolled/design';
import { useCommandPalette } from '@/stores/useCommandPalette';
import { McpPaletteProvider } from '@/mcp';
import {
  CollectionsContextProvider,
  CollectionsCreateProvider,
  CollectionsNavigationProvider,
} from './providers/collections';
import { CharactersProvider } from './providers/characters';
import { ContextProvider } from './providers/context';
import { DataProvider } from './providers/data';
import { FilterKeysHintProvider } from './providers/filterKeys';
import { FilterProvider } from './providers/filters';
import { FunProvider } from './providers/fun';
import { GlobalSearchProvider } from './providers/globalSearch';
import { HelpProvider } from './providers/help';
import { NavigationProvider } from './providers/navigation';
import { PinCurrentProvider, PinnedSearchesProvider } from './providers/pinned';
import { RecentsProvider } from './providers/recents';
import { ServerProfileProvider } from './providers/serverProfile';
import { SyncProvider } from './providers/sync';
import { TogglesProvider } from './providers/toggles';

export function Palette() {
  const open = useCommandPalette((s) => s.open);
  const setOpen = useCommandPalette((s) => s.setOpen);
  const query = useCommandPalette((s) => s.query);
  const setQuery = useCommandPalette((s) => s.setQuery);

  return (
    <CommandDialog
      open={open}
      onOpenChange={setOpen}
      label="Command palette"
      shouldFilter={false}
      footer={<PaletteFooter />}
    >
      <CommandInput
        value={query}
        onValueChange={setQuery}
        placeholder="Search or jump to…"
        onBack={() => setOpen(false)}
        trailing={
          <span className="bg-muted text-muted-foreground hidden shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[11.5px] font-bold md:inline">
            Type ? for shortcuts
          </span>
        }
      />
      <CommandList>
        <HelpProvider />
        <FilterKeysHintProvider />
        <CommandEmpty>No results.</CommandEmpty>
        {/* Page-bound context commands rank above everything else. */}
        <ContextProvider />
        <CollectionsContextProvider />
        <PinCurrentProvider />
        {/* Parsed-input commands (filter syntax) — also explicit user intent. */}
        <FilterProvider />
        {/* Personal curation above globals. */}
        <RecentsProvider />
        <PinnedSearchesProvider />
        {/* Commands the typed text clearly means ("go to quests", "level u"); the rest sit below search. */}
        <NavigationProvider placement="top" />
        <CharactersProvider placement="top" />
        {/* Search results. */}
        <GlobalSearchProvider />
        {/* Static navigation and write actions. */}
        <NavigationProvider placement="rest" />
        <CollectionsNavigationProvider />
        <CollectionsCreateProvider />
        <CharactersProvider placement="rest" />
        <TogglesProvider />
        <SyncProvider />
        <ServerProfileProvider />
        <McpPaletteProvider />
        <DataProvider />
        <FunProvider />
      </CommandList>
    </CommandDialog>
  );
}

function PaletteFooter() {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <span className="inline-flex items-center gap-1">
          <Kbd>↑</Kbd>
          <Kbd>↓</Kbd>
          navigate
        </span>
        <span className="inline-flex items-center gap-1">
          <Kbd>↵</Kbd>
          select
        </span>
        <span className="inline-flex items-center gap-1">
          <Kbd>esc</Kbd>
          close
        </span>
      </div>
      <span className="inline-flex items-center gap-1">
        <Kbd>?</Kbd>
        shortcuts
      </span>
    </div>
  );
}
