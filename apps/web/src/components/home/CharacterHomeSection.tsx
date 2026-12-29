import { useEffect, useRef, useState } from 'react';
import { Pencil, TrendingUp } from 'lucide-react';
import { z } from 'zod';
import { Button } from '@scrolled/design';
import type { Features } from '@/hooks/useFeatures';
import { useActiveCharacter } from '@/hooks/useCharacters';
import { useUserSetting } from '@/hooks/useUserSetting';
import { useCharacterEditor } from '@/stores/characterEditor';
import { CharacterMonogram } from '@/components/characters/CharacterMonogram';
import { LevelStepper } from '@/components/characters/LevelStepper';
import { useClassName } from '@/components/characters/useCharacterClass';
import { CharacterPrompt } from './CharacterPrompt';
import { HomeSection } from './HomeSection';
import { QuestSuggestionsPanel } from './QuestSuggestionsPanel';
import { TrainingPanel } from './TrainingPanel';

const PROMPT_DISMISSED_KEY = 'home.characterPrompt.dismissed';
const dismissedSchema = z.boolean();

/** The active character's quests and training spots, or a short prompt to add one. */
export function CharacterHomeSection({ features }: { features: Features }) {
  const { character, characters, loading } = useActiveCharacter();
  const dismissed = useUserSetting(PROMPT_DISMISSED_KEY, dismissedSchema, false);
  const className = useClassName();
  const openEdit = useCharacterEditor((s) => s.openEdit);
  const leveledTo = useLevelChange(character?.id ?? null, character?.level ?? null);

  if (loading || dismissed.query.isPending) return null;
  if (!character) {
    if (dismissed.value) return null;
    return (
      <CharacterPrompt recent={characters[0] ?? null} onDismiss={() => void dismissed.set(true)} />
    );
  }

  const panels = [
    features.hasQuests && <QuestSuggestionsPanel key="quests" character={character} />,
    features.hasMobs && <TrainingPanel key="mobs" character={character} />,
  ].filter(Boolean);

  return (
    <HomeSection title={`For ${character.name}`}>
      <div className="bg-card shadow-float rounded-[18px] px-[18px] py-4">
        <div className="flex flex-wrap items-center gap-3.5">
          <CharacterMonogram character={character} size={52} />
          <div className="min-w-0">
            <div className="font-display truncate text-[21px] font-semibold leading-tight">
              {character.name}
            </div>
            {/* The level stepper beside it shows the level, so only the class goes here. */}
            {className(character.jobId) && (
              <div className="text-muted-foreground mt-0.5 text-[13.5px] font-semibold">
                {className(character.jobId)}
              </div>
            )}
          </div>
          <div className="ml-auto flex items-center gap-2">
            <LevelStepper character={character} />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              icon={Pencil}
              onClick={() => openEdit(character)}
            >
              Edit
            </Button>
          </div>
        </div>
        {leveledTo != null && (
          <p
            role="status"
            className="mt-3 flex items-center gap-2 rounded-[14px] bg-[var(--surface-sunken)] px-3 py-2.5 text-[13px] shadow-[var(--shadow-input)]"
          >
            <TrendingUp className="h-4 w-4" />
            Level {leveledTo} saved. The suggestions below are for this level.
          </p>
        )}
        {panels.length > 0 && (
          <div className="mt-3.5 grid items-start gap-3.5 lg:grid-cols-[1.35fr_1fr]">{panels}</div>
        )}
      </div>
    </HomeSection>
  );
}

/** The new level after the player changes it here, until they switch character. */
function useLevelChange(characterId: number | null, level: number | null): number | null {
  const seen = useRef<{ id: number | null; level: number | null }>({ id: characterId, level });
  const [changed, setChanged] = useState<number | null>(null);
  useEffect(() => {
    if (seen.current.id !== characterId) setChanged(null);
    else if (level != null && seen.current.level != null && level !== seen.current.level) {
      setChanged(level);
    }
    seen.current = { id: characterId, level };
  }, [characterId, level]);
  return changed;
}
