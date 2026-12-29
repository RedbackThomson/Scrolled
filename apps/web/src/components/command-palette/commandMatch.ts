function normalize(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * The typed text is the whole phrase ("pebble"), or its start past the first
 * word ("level u", "add c"). A bare first word such as "level" or "add" could be
 * an ordinary search, so it never counts.
 */
function isClearPhrase(q: string, phrase: string): boolean {
  if (q.length < 3) return false;
  if (q === phrase) return true;
  const firstWord = phrase.split(' ')[0]!;
  return phrase.startsWith(q) && q.length > firstWord.length + 1;
}

export interface MatchableCommand {
  id: string;
  phrases: readonly string[];
}

/**
 * The one command of a set that may rank above search results: a clear match
 * that the text also picks out from its siblings. "go to s" clearly means some
 * page but not which, so none is lifted; "go to sett" lifts Settings because
 * every other match ("go to settings → appearance", …) extends its phrase.
 * Ties go to the earlier command.
 */
export function clearlyMeant(query: string, commands: readonly MatchableCommand[]): string | null {
  const q = normalize(query);
  const matches = commands.flatMap((c) =>
    c.phrases
      .map(normalize)
      .flatMap((phrase) => (isClearPhrase(q, phrase) ? [{ id: c.id, phrase }] : [])),
  );
  if (matches.length === 0) return null;
  const shortest = matches.reduce((a, b) => (b.phrase.length < a.phrase.length ? b : a));
  return matches.every((m) => m.phrase.startsWith(shortest.phrase)) ? shortest.id : null;
}

/** Looser match for the group below search results: every typed word appears somewhere. */
export function isLooseMatch(query: string, haystack: string): boolean {
  const hay = normalize(haystack);
  return normalize(query)
    .split(' ')
    .every((w) => hay.includes(w));
}
