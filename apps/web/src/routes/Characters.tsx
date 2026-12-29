import { useState } from 'react';
import { Pencil, Trash2, UserPlus } from 'lucide-react';
import { Button, Chip, Skeleton } from '@scrolled/design';
import { CharacterMonogram } from '@/components/characters/CharacterMonogram';
import { DeleteCharacterDialog } from '@/components/characters/CharacterEditorHost';
import { LevelStepper } from '@/components/characters/LevelStepper';
import { useClassName } from '@/components/characters/useCharacterClass';
import { CHARACTER_LIMIT_MESSAGE, MAX_CHARACTERS, type CharacterRecord } from '@/db/user';
import { useActiveCharacter, useCharacterActions } from '@/hooks/useCharacters';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useDoneQuestCounts } from '@/hooks/useQuestTicks';
import { useCharacterEditor } from '@/stores/characterEditor';
import { cn } from '@scrolled/design';

const STAT_LABELS = [
  ['str', 'STR'],
  ['dex', 'DEX'],
  ['int', 'INT'],
  ['luk', 'LUK'],
] as const;

export default function Characters() {
  usePageTitle('Characters');
  const { character: active, characters, loading } = useActiveCharacter();
  const openAdd = useCharacterEditor((s) => s.openAdd);
  const [deleting, setDeleting] = useState<CharacterRecord | null>(null);
  const atLimit = characters.length >= MAX_CHARACTERS;
  const doneCounts = useDoneQuestCounts();

  return (
    <div className="max-w-5xl space-y-6">
      <header>
        <h1 className="font-display text-4xl font-semibold leading-none">Characters</h1>
        <p className="text-muted-foreground mt-2 text-sm">
          The active character personalises Home and the list filters.
        </p>
      </header>

      {loading ? (
        <Skeleton rows={3} />
      ) : (
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {characters.map((c) => (
            <CharacterCard
              key={c.id}
              character={c}
              active={c.id === active?.id}
              doneCount={doneCounts[c.id] ?? 0}
              onDelete={() => setDeleting(c)}
            />
          ))}
          <button
            type="button"
            onClick={atLimit ? undefined : openAdd}
            aria-disabled={atLimit}
            className={cn(
              'sc-focus-ring text-muted-foreground flex min-h-[180px] flex-col items-center justify-center gap-2 rounded-[18px] border-2 border-dashed border-[var(--border-1)] p-4 text-center font-bold',
              atLimit ? 'cursor-default' : 'hover:text-foreground',
            )}
          >
            <UserPlus className="h-6 w-6" />
            {atLimit ? CHARACTER_LIMIT_MESSAGE : 'Add character'}
          </button>
        </div>
      )}

      <DeleteCharacterDialog character={deleting} onClose={() => setDeleting(null)} />
    </div>
  );
}

function CharacterCard({
  character,
  active,
  doneCount,
  onDelete,
}: {
  character: CharacterRecord;
  active: boolean;
  doneCount: number;
  onDelete: () => void;
}) {
  const className = useClassName();
  const { activate } = useCharacterActions();
  const openEdit = useCharacterEditor((s) => s.openEdit);
  const stats = STAT_LABELS.filter(([k]) => character.stats[k] != null);

  return (
    <div
      className={cn(
        'bg-card shadow-float flex flex-col gap-3 rounded-[18px] border-2 border-transparent p-4',
        active && 'border-[var(--accent)] shadow-[0_0_0_4px_var(--accent-glow)]',
      )}
    >
      <div className="flex items-center gap-3">
        <CharacterMonogram character={character} size={64} />
        <div className="min-w-0">
          <div className="font-display truncate text-[19px] font-semibold leading-tight">
            {character.name}
          </div>
          {/* The level stepper on the card shows the level, so only the class goes here. */}
          {className(character.jobId) && (
            <div className="text-muted-foreground mt-0.5 text-[13px] font-semibold">
              {className(character.jobId)}
            </div>
          )}
        </div>
        {active && (
          <span className="ml-auto self-start">
            <Chip tone="accent">Active</Chip>
          </span>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {stats.length > 0 ? (
          stats.map(([k, label]) => (
            <span
              key={k}
              className="rounded-[9px] bg-[var(--surface-sunken)] px-2 py-1 text-[12.5px] font-bold shadow-[var(--shadow-input)]"
            >
              <span className="text-muted-foreground mr-1 font-semibold">{label}</span>
              {character.stats[k]!.toLocaleString()}
            </span>
          ))
        ) : (
          <span className="text-muted-foreground text-xs">No stats saved</span>
        )}
      </div>
      <div className="text-muted-foreground text-xs">
        {doneCount.toLocaleString()} {doneCount === 1 ? 'quest' : 'quests'} marked done
      </div>
      <div>
        <LevelStepper character={character} />
      </div>
      <div className="mt-auto flex flex-wrap items-center gap-1.5">
        {!active && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => activate.mutate(character.id)}
          >
            Make active
          </Button>
        )}
        <Button
          type="button"
          variant="secondary"
          size="sm"
          icon={Pencil}
          onClick={() => openEdit(character)}
        >
          Edit
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          icon={Trash2}
          className="ml-auto"
          aria-label={`Delete ${character.name}`}
          onClick={onDelete}
        />
      </div>
    </div>
  );
}
