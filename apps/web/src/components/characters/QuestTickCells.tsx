import { Lock } from 'lucide-react';
import { Chip, TickButton } from '@scrolled/design';
import { useQuestTickContext } from './questTickContext';

export function QuestTickCell({ id, name, size }: { id: number; name: string; size?: number }) {
  const ctx = useQuestTickContext();
  if (!ctx?.character) return null;
  const done = ctx.done.has(id);
  return (
    <TickButton
      checked={done}
      size={size}
      label={done ? `Mark ${name} not done` : `Mark ${name} done`}
      onChange={() => ctx.toggle(id, name)}
    />
  );
}

/** Done, ready to start, or how many earlier quests are still open. */
export function QuestStatusCell({ id }: { id: number }) {
  const ctx = useQuestTickContext();
  if (!ctx?.character) return null;
  if (ctx.done.has(id)) return <Chip>Done</Chip>;
  const open = (ctx.prerequisites[id] ?? []).filter((p) => !ctx.done.has(p)).length;
  if (open === 0) return <Chip tone="accent">Ready</Chip>;
  return <Chip icon={Lock}>Needs {open} earlier</Chip>;
}
