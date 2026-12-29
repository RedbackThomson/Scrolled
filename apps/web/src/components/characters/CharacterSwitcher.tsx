import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Check,
  ChevronDown,
  EyeOff,
  Pencil,
  Search,
  UserPlus,
  UserRound,
  Users,
} from 'lucide-react';
import { cn, IconButton, TextField } from '@scrolled/design';
import { PopoverPanel } from '@/components/common/PopoverPanel';
import { CHARACTER_LIMIT_MESSAGE, MAX_CHARACTERS, type CharacterRecord } from '@/db/user';
import { useActiveCharacter, useCharacterActions } from '@/hooks/useCharacters';
import { useIsMobile } from '@/hooks/useIsMobile';
import { usePopover } from '@/hooks/usePopover';
import { useCharacterEditor } from '@/stores/characterEditor';
import { CharacterMonogram } from './CharacterMonogram';
import { useCharacterSummary } from './useCharacterSummary';

/** Past this many, scanning the list is slower than typing a few letters. */
const SEARCH_FROM = 8;

/** The header control showing who pages are personalised for. */
export function CharacterSwitcher() {
  const { character, characters, loading } = useActiveCharacter();
  const isMobile = useIsMobile();
  const summary = useCharacterSummary();
  const { open, setOpen, close, coords, triggerRef, popoverRef } = usePopover<HTMLButtonElement>({
    gap: 10,
  });

  if (loading) return null;

  const trigger = character ? (
    isMobile ? (
      <span className="px-1">
        <CharacterMonogram character={character} size={34} showLevel />
      </span>
    ) : (
      <>
        <CharacterMonogram character={character} size={34} />
        <span className="flex min-w-0 flex-col items-start leading-tight">
          <span className="max-w-[10rem] truncate">{character.name}</span>
          <small className="text-muted-foreground max-w-[10rem] truncate text-[11.5px] font-semibold">
            {summary(character, true)}
          </small>
        </span>
        <ChevronDown className="text-muted-foreground h-4 w-4" />
      </>
    )
  ) : isMobile ? (
    <UserRound className="text-muted-foreground mx-auto h-4 w-4" />
  ) : (
    <>
      <UserPlus className="text-muted-foreground h-4 w-4" />
      <span className="text-muted-foreground font-semibold">
        {characters.length > 0 ? 'Choose character' : 'Add character'}
      </span>
    </>
  );

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={
          character ? `${character.name}, ${summary(character)}. Switch character` : 'Characters'
        }
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'bg-card shadow-float ease-spring sc-focus-ring flex h-11 items-center gap-2 rounded-full text-sm font-bold transition-transform duration-300 hover:-translate-y-0.5',
          isMobile ? 'w-11 justify-center' : character ? 'pl-[5px] pr-3' : 'px-3.5',
          open && 'outline outline-4 outline-[var(--accent-glow)]',
        )}
      >
        {trigger}
      </button>
      {open && (
        <PopoverPanel
          label="Characters"
          onClose={close}
          panelRef={popoverRef}
          coords={coords}
          align="right"
          widthClassName="w-[340px]"
          className="p-2.5"
        >
          <SwitcherBody active={character} characters={characters} onDone={close} />
        </PopoverPanel>
      )}
    </>
  );
}

function SwitcherBody({
  active,
  characters,
  onDone,
}: {
  active: CharacterRecord | null;
  characters: CharacterRecord[];
  onDone: () => void;
}) {
  const navigate = useNavigate();
  const summary = useCharacterSummary();
  const { activate, browseWithoutCharacter } = useCharacterActions();
  const openAdd = useCharacterEditor((s) => s.openAdd);
  const openEdit = useCharacterEditor((s) => s.openEdit);
  const isMobile = useIsMobile();
  const [query, setQuery] = useState('');
  const [limitHit, setLimitHit] = useState(false);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return characters;
    return characters.filter((c) => `${c.name} ${summary(c)}`.toLowerCase().includes(q));
  }, [characters, query, summary]);

  return (
    <div className="flex flex-col">
      <div className="font-display px-2 pb-2 pt-1.5 text-[15px] font-semibold">Characters</div>
      {characters.length > SEARCH_FROM && (
        <div className="px-1 pb-2">
          <TextField
            size="sm"
            variant="sunken"
            icon={Search}
            placeholder="Find a character"
            aria-label="Find a character"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
        </div>
      )}
      {characters.length === 0 ? (
        <p className="text-muted-foreground px-2 pb-2 text-sm">
          No characters yet. Add one to see quests and gear for your level.
        </p>
      ) : (
        <ul className="-mx-1 max-h-[min(360px,50dvh)] overflow-y-auto px-1">
          {shown.map((c) => {
            const on = c.id === active?.id;
            return (
              <li
                key={c.id}
                className={cn(
                  'flex items-center gap-1 rounded-[14px] pr-1.5',
                  on ? 'bg-[var(--surface-selected)]' : 'hover:bg-[var(--surface-row-hover)]',
                )}
              >
                <button
                  type="button"
                  aria-current={on}
                  onClick={() => {
                    if (!on) activate.mutate(c.id);
                  }}
                  className="sc-focus-ring flex min-w-0 flex-1 items-center gap-3 rounded-[14px] p-2 text-left"
                >
                  <CharacterMonogram character={c} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14.5px] font-bold">{c.name}</span>
                    <span className="text-muted-foreground block truncate text-[12.5px]">
                      {summary(c)}
                    </span>
                  </span>
                  {on && <Check className="h-4 w-4 shrink-0 text-[color:var(--accent-text)]" />}
                </button>
                <IconButton
                  icon={Pencil}
                  variant="ghost"
                  size={isMobile ? 44 : 34}
                  label={`Edit ${c.name}`}
                  onClick={() => {
                    onDone();
                    openEdit(c);
                  }}
                />
              </li>
            );
          })}
          {shown.length === 0 && (
            <li className="text-muted-foreground px-2 py-2 text-sm">No character matches.</li>
          )}
        </ul>
      )}
      <div className="mx-1 my-2 h-0.5 rounded bg-[var(--border-1)]" />
      <MenuLink
        icon={<UserPlus className="h-4 w-4" />}
        onClick={() => {
          if (characters.length >= MAX_CHARACTERS) {
            setLimitHit(true);
            return;
          }
          onDone();
          openAdd();
        }}
      >
        Add character
      </MenuLink>
      {limitHit && (
        <p role="alert" className="text-muted-foreground px-2.5 pb-1 text-xs">
          {CHARACTER_LIMIT_MESSAGE}
        </p>
      )}
      {characters.length > 0 && (
        <MenuLink
          icon={<Users className="h-4 w-4" />}
          onClick={() => {
            onDone();
            navigate('/characters');
          }}
        >
          Manage characters
        </MenuLink>
      )}
      {active && (
        <MenuLink
          icon={<EyeOff className="h-4 w-4" />}
          onClick={() => {
            void browseWithoutCharacter();
            onDone();
          }}
        >
          Browse without a character
        </MenuLink>
      )}
    </div>
  );
}

function MenuLink({
  icon,
  onClick,
  children,
}: {
  icon: ReactNode;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="sc-focus-ring flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm font-semibold hover:bg-[var(--surface-row-hover)] [&>svg]:text-[color:var(--text-2)]"
    >
      <span className="text-muted-foreground">{icon}</span>
      {children}
    </button>
  );
}
