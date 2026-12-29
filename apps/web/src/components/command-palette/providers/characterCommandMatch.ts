function normalize(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * True when the typed text can only mean this command: it is the start of one
 * of the command's phrases and goes past that phrase's first word ("level u",
 * "add c"), or it is the whole of one ("pebble" for "Switch to Pebble"). A bare
 * first word such as "level" or "add" could be an ordinary search, so it never
 * lifts the command above search results.
 */
export function isClearMatch(query: string, phrases: readonly string[]): boolean {
  const q = normalize(query);
  if (q.length < 3) return false;
  return phrases.some((raw) => {
    const phrase = normalize(raw);
    if (q === phrase) return true;
    const firstWord = phrase.split(' ')[0]!;
    return phrase.startsWith(q) && q.length > firstWord.length + 1;
  });
}

/** Looser match for the group below search results: every typed word appears somewhere. */
export function isLooseMatch(query: string, haystack: string): boolean {
  const hay = normalize(haystack);
  return normalize(query)
    .split(' ')
    .every((w) => hay.includes(w));
}
