/** The Status filter's values, in the order they are offered; labels match the column's chips. */
export const QUEST_STATUS_OPTIONS = ['ready', 'locked', 'done'] as const;
const QUEST_STATUS_LABELS: Record<string, string> = {
  ready: 'Ready',
  locked: 'Needs earlier',
  done: 'Done',
};
export const questStatusLabel = (value: string) => QUEST_STATUS_LABELS[value] ?? value;
