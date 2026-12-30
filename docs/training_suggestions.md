# Training suggestions

The homepage's "Where to train" panel suggests maps for the active character. The ranking is in `@scrolled/game-db` (`domain/trainingSpots.ts`, `getTrainingSuggestions` in `db/queries/suggestions.ts`). It reuses the mob comparison (`docs/mob_comparison.md`) and the grind score (`docs/grind_score.md`), so the homepage and a mob's page never disagree about a mob.

## How it ranks

1. **Which mobs:** the mob comparison's population, without its oddities. Mobs that act as bosses are left out (see below).
2. **Levels:** from 5 below the player up to the server's EXP level limit. If fewer spots than the panel shows are found, it looks another 5 levels lower, down to 30 below.
3. **Rank:** the mob's EXP-per-HP percentile among mobs near its level. This is the same number its page shows ("better than X% of monsters near its level"), so the ranking measures how much a mob pays for the HP you chew through, compared with its neighbours. It doesn't measure EXP per minute.
4. **Too sparse to farm:** a mob is left out when its highest-scoring grind map is not reachable on foot, or allows fewer kills a minute than 0.6 × the median among mobs near its level. Kills a minute come from the grind score's lap model, scaled by the server's spawn-rate rule. The floor is relative because maps get larger and sparser as levels rise: Lion King's Castle maps allow 10–15 kills a minute, a one-spawn Fairy map about 11, and a typical level-30 map about 30.
5. **One row per map:** each mob is placed on its highest-scoring grind map. Mobs that share a map are listed together.

Without grind data, mobs are placed on the map where they spawn most and nothing is density-checked. Without spawn data there is no population, and the panel says so.

## Mobs that act as bosses

The game data's `boss` flag is set on some mobs that fill a field and respawn like any other, such as the Lion King's Castle mobs, which players train on. The site decides by behaviour instead: a flagged mob is ordinary when, on a non-event map a player can walk to, at least 3 of it spawn and they refill within 60 seconds. Every other flagged mob stays a boss, including scripted bosses, spawn points that never refill, and libraries built before respawn timers were stored. The rule is one SQL expression (`actsAsBossSql` in `db/queries/mobBosses.ts`) built from the constants in `domain/mobBoss.ts`. Mob records carry the result as `actsAsBoss`.

The numbers come from the data:

- **60 seconds:** unflagged spawn rows refill in 0–60 s, apart from a few field mobs that take 120 s to 3 hours. Flagged rows refill in 0, 1, 10, 30 or 60 s for the field-like ones, and in 300 s or more, or never, for the rest.
- **3 together:** the Lion King's Castle mobs have at least 4 spawn points on a map. The only other flagged mobs that refill quickly on a reachable map are a level 95 Male Boss with 2 on Showa Street 3, and Zoo mobs with 1 or 2. Three is the smallest number between them.
- **Reachable on foot:** quest-instance bosses also refill at 0 s, so this requirement keeps them as bosses.
- **Daily limits:** the game files carry no trace of them.

On a full library the rule treats six flagged mobs as ordinary: Crocky the Gatekeeper, Reindeer, Blood Reindeer, Grey Vulture, Bearwolf and Castle Golem. An author can correct any mob in the admin app.

The rule drives everything visitors see:

- the Mobs list's Boss column, chip and filter, including saved searches and links that use it
- the mob page's chip and info row, and whether it shows the magic damage section
- hover cards and the palette's `boss` filter
- the mob comparison, the grind score's shared-map bonus and these suggestions

The raw flag stays stored as `isBoss`. Developers see it on a mob page when the two differ, and MCP results include both.

## Calibration against the 2025 leveling guide

The check used the royals.ms "2025 Leveling Guide" at levels 20, 30, … 120, 135 and 150. Only guide picks within 5 levels above the player count, because the limit rules the rest out. The author says the guide's levels are rough. Levels 30, 50, 70, 90, 110 and 135 were held back. Only the density share was tuned, on the other seven levels.

"Spots hit" counts top-5 rows that hold a guide pick; "levels hit" counts levels with at least one.

| Variant                                              | Tuning: spots / levels | Held out: spots / levels |
| ---------------------------------------------------- | ---------------------- | ------------------------ |
| Previous panel (EXP per HP, own outlier cut)         | 2 / 2 of 7             | 6 / 4 of 6               |
| Percentile, fixed floor of 15 kills a minute         | 13 / 6 of 7            | 8 / 5 of 6               |
| **Percentile, relative floor 0.6 (shipped)**         | 12 / 5 of 7            | 9 / 6 of 6               |
| Average of EXP-per-HP and EXP percentiles, floor 0.6 | 11 / 5 of 7            | 8 / 6 of 6               |
| Maps by EXP a minute across all their mobs           | 12 / 5 of 7            | 14 / 5 of 6              |

- **The sample is small.** About 3 to 15 guide picks are allowed per level, so the differences between the last four rows are within noise. The shipped variant was kept because it is the simplest and it fixes both known problems. The fixed floor left out Lion King's Castle, and every variant without a floor suggested one-spawn Fairy and Jr. Boogie maps.
- **Maps by EXP a minute** looks best on held-out spots, but it lists every mob on a map, which gives it more chances to hit. It also ignores HP, so at levels 40–60 it suggests HP-heavy mobs such as Bellflower Roots that only a strong character can farm. Fixing that needs a damage model, which was dropped.
- **Misses:**
  - At level 40, the guide's dense subway and Ludibrium mobs rank below Nightmare, Flyeye and others on EXP per HP.
  - At level 120, the guide's Ulu City and Skele picks are levels 110–113, just under the 115 floor. The search only widens when spots run short.
  - At level 70, a two-spawn D. Roy map passes the floor.
  - The guide's party-quest and quest advice is out of scope.

## Which numbers are general

General, and kept in `domain/`: the comparison bands, the 0.6 density share, the 60 s field respawn cut-off, looking 5 levels below and widening in 5-level steps to 30, and the 10 levels above used when a server sets no limit.

Per server, and kept in the profile: the EXP level limit (`systems.expLevelsAbove`, 5 on the MapleRoyals-compatible profile, unset elsewhere) and the spawn-rate rule (`systems.spawnRate`). Nothing in the code names a mob, map or id.
