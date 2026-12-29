# Content rules

A dataset built from game files carries leftovers: unused quests, test mobs,
maps nothing leads to. Scrolled shows all of it by default, because showing junk
is better than hiding something real. A **rules file** is how a dataset's author
decides what to hide and what to correct. Nothing is hidden or changed without
one, and Scrolled never decides on its own what is valid in a dataset.

One rules file is complete by itself. It holds the author's choices about single
entries, their rules, their corrections and their notes. It is shared by hand:
there is no official list and nothing is fetched.

## The admin app

`apps/admin` is a separate static app for writing rules files. It runs in the
browser with no server and opens a `.scrolled-dataset` with the same importer as
the website. The dataset and the draft stay on your computer.

```sh
nix develop -c pnpm dev:admin
```

Build it like any static site with `nix develop -c pnpm --filter @scrolled/admin build`
(output in `apps/admin/dist`).

It has three places:

- **Browse**: search and filter each type, hide or keep entries, see why an
  entry is visible or hidden, correct its details, and add or remove links
  (drops, the maps a mob appears on, the maps an NPC stands on). A filter can be
  turned into a rule.
- **Rules**: write rules as sentences ("Hide quests where all of these are
  true"), see the live match count, what changed since the last edit, and which
  matches are new since you last marked the rule as reviewed. Starter rules are
  offered switched off.
- **Save**: what saving would hide or bring back, the corrections list (with a
  flag when the game files changed under a correction), pasting a table of
  drops, and export, open, compare and start fresh.

Every change can be undone. The draft is kept in the browser between visits;
**Save** marks the point the summary compares against, and **Export rules file**
writes the file you share.

### What decides visibility

1. Your choice about one entry beats every rule.
2. A Keep rule beats a Hide rule.
3. Order never matters.

Corrections apply before rules, so a rule sees corrected values. A rule whose
conditions rely on something missing (no maps, no drops) gets a caution, because
missing data doesn't prove an entry is gone. A mob on a map with an unknown spawn
point still counts as appearing there.

### Comparing two files

**Compare with another rules file** lists every difference and changes nothing
until you pick. Entries the other file keeps visible, and yours has no choice
about, are combined in one step. When you take their version of something you
also wrote a note on, your note stays unless you pick theirs.

## The file format

A rules file is JSON with the extension `.scrolled-rules`. It is validated
strictly on load: unknown keys, unknown fields or operators, and files from a
newer version are rejected with a readable reason. The schema is
`packages/game-db/src/db/content/rulesFile.ts`.

```json
{
  "format": "scrolled-rules",
  "version": 1,
  "name": "My server",
  "owner": "Optional",
  "notes": "Optional",
  "reviewedAgainst": { "dataset": "local-2026-12-30", "revision": 22 },
  "choices": [
    {
      "type": "mob",
      "id": 9990000,
      "name": "Test Dummy Plain",
      "decision": "hide",
      "note": "Shown to visitors"
    }
  ],
  "rules": [
    {
      "id": "r-1",
      "name": "Quests that ended in the past",
      "enabled": true,
      "action": "hide",
      "type": "quest",
      "match": "all",
      "conditions": [{ "field": "ends", "op": "before", "value": "2026-12-29" }],
      "seen": [1001, 1002]
    }
  ],
  "corrections": [
    {
      "id": "c-1",
      "kind": "value",
      "type": "mob",
      "entity": { "id": 100100, "name": "Snail" },
      "field": "level",
      "from": 1,
      "to": 2
    },
    {
      "id": "c-2",
      "kind": "link",
      "link": "mobDrop",
      "op": "add",
      "from": { "id": 7220001, "name": "Nine-Tailed Fox" },
      "to": { "id": 4031793, "name": "Old Fox's Tail" }
    }
  ]
}
```

- `type` is one of `quest`, `mob`, `item`, `equip`, `weapon`, `map`, `npc`.
  Every entry is saved with its name next to its ID, so a file stays readable
  when the dataset changes.
- A condition is `{ field, op, value? }`, or a group
  `{ group: "all" | "any", conditions: [...] }`. Fields are the ids in
  `packages/game-db/src/db/content/fields.ts`; each has a kind, and the
  operators allowed for it are: text `contains`, `notContains`, `startsWith`,
  `equals`, `nonLatin`, `latinOnly`; numbers `gte`, `lte`, `eq`, `gt`, `lt`;
  dates `before`, `after`, `set`, `unset`; yes or no `yes`, `no`. Rules are
  turned into SQL only through that catalogue, with every value bound, so a file
  can't inject a query.
- `nonLatin` means the name has letters outside the Latin alphabet. It can't tell
  one Latin-script language from another.
- `seen` lists the matches the author has reviewed, so new matches can be
  flagged without revision numbers.
- A value correction keeps the original in `from`. A link correction adds or
  removes a drop (`mobDrop`), a mob's map (`mobMap`) or an NPC's map (`npcMap`).
  If the game files no longer hold `from`, or the entry is gone, the correction
  is flagged in the admin app and on import, never dropped silently.

Drop rates, quantities, and revive, summon and summoning-item links are not
part of the format.

## Using a rules file on the website

With no rules file, the website behaves exactly as it does without this feature.
With one, hidden entries leave lists, search, counts, related links, MCP results
and homepage suggestions. A direct link still opens, with a short note and the
author's reason. Corrected details carry a quiet "Corrected" marker. Collections
and other user data that point at a hidden entry keep working.

Applying a rules file never needs a full re-import: the website reverts the last
file's corrections and applies the new one in place.

### Self-hosted, or importing your own files

When visitors import their own game files (the default build), **Settings →
Content rules** lets them load a rules file, replace or remove it, and switch
hidden content back on. The file stays on their device and is applied again
after each dataset install.

### A managed build

A managed build bakes the rules file into the dataset bundle, so every visitor
gets the result and there is no switch to show hidden content. Either pass it
when building the bundle:

```sh
nix develop -c pnpm dataset:build ~/wz \
  --profile-file <deployment-repo>/server-profile.json \
  --version 2026-12-30 --display-name "My server" \
  --rules <deployment-repo>/content.scrolled-rules \
  --out <deployment-repo>/datasets
```

or apply it to a bundle that is already built:

```sh
nix develop -c pnpm dataset:apply-rules <deployment-repo>/datasets/<family>/<version>/manifest.json \
  --rules <deployment-repo>/content.scrolled-rules \
  --out <deployment-repo>/datasets [--version <new-label>]
```

Both print how many entries were hidden and which corrections were flagged.
See [`fixed_dataset_deployment.md`](fixed_dataset_deployment.md) for the rest of
a managed build.
