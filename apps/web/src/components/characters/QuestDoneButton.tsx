import { Check, CircleCheck } from 'lucide-react';
import { Button } from '@scrolled/design';
import { useQuestTicks } from '@/hooks/useQuestTicks';

/** Marks the quest finished for the active character; hidden without one. */
export function QuestDoneButton({ questId, questName }: { questId: number; questName: string }) {
  const { character, done, toggle } = useQuestTicks();
  if (!character) return null;
  const isDone = done.has(questId);
  return (
    <Button
      type="button"
      variant="secondary"
      icon={isDone ? CircleCheck : Check}
      aria-pressed={isDone}
      onClick={() => toggle(questId, questName)}
      title={isDone ? `Mark not done for ${character.name}` : `Mark done for ${character.name}`}
    >
      {isDone ? `Done for ${character.name}` : 'Mark done'}
    </Button>
  );
}
