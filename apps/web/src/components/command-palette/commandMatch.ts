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
  /** Commands of one kind ("switch to <name>") may rank above search together. */
  kind?: string;
}

/**
 * The commands of a set that may rank above search results, in the set's order.
 * Each must be a clear match. When the matches are all one kind, the whole group
 * goes up ("switch to" lists every character); otherwise the text must pick out
 * one command. "go to s" clearly means some page but not which, so none is
 * lifted; "go to sett" lifts Settings because every other match ("go to settings
 * → appearance", …) extends its phrase. Ties go to the earlier command.
 */
export function clearlyMeant(query: string, commands: readonly MatchableCommand[]): string[] {
  const q = normalize(query);
  const matches = commands.flatMap((c) =>
    c.phrases
      .map(normalize)
      .flatMap((phrase) => (isClearPhrase(q, phrase) ? [{ command: c, phrase }] : [])),
  );
  if (matches.length === 0) return [];
  const kind = matches[0]!.command.kind;
  if (kind !== undefined && matches.every((m) => m.command.kind === kind)) {
    return [...new Set(matches.map((m) => m.command.id))];
  }
  const shortest = matches.reduce((a, b) => (b.phrase.length < a.phrase.length ? b : a));
  return matches.every((m) => m.phrase.startsWith(shortest.phrase)) ? [shortest.command.id] : [];
}

/** Looser match for the group below search results: every typed word appears somewhere. */
export function isLooseMatch(query: string, haystack: string): boolean {
  const hay = normalize(haystack);
  return normalize(query)
    .split(' ')
    .every((w) => hay.includes(w));
}
