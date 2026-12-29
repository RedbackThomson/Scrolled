# Map grind score

For each map a mob spawns on, a score for how good that map is for farming it. It is shown on the mob page ("Appears on", best map first) and on the map page (next to each mob).

## Formula

```
score = kills/min × spawn-rate factor × share^1.5 × 2^shared × (0.05 if not reachable on foot)
```

- **Which spawns count for a mob (card families):** a spawn counts toward mob T in three cases:
  - it is T;
  - its Mob.wz `info/mbookID` is T, e.g. a transforming form;
  - it is a mob without its own Monster Book card whose `info/revive` releases T, e.g. a box that releases T when broken.

  A shell with no card counts only as what it releases, once per entry, so a house that releases six fish counts as six. A carded mob that releases another carded mob counts as both. The card list comes from the Monster Book card items (`Item.wz/Consume/0238.img`, `info/mob`). The revive lists are read per entry, because `mob_summons` keeps each child only once. Every count below uses these families.

- **kills/min:** one closed lap over the mob's spawn points at base speed.
  - The walk graph covers footholds, ropes and ladders, drops, jumps, and portals within the map. Spawns on one floor within attack reach count as one stop. Swim maps move in straight lines.
  - With cycle = lap + 1 s per kill, each spawn point refills after the longest of the cycle, an 8 s floor and its own `mobTime`. A point with a negative `mobTime` spawns once and never refills, so it adds nothing.
  - Long timers are farmed by changing channel instead. kills/min is the better of `Σ 60 / max(cycle, 8, mobTime)` and `60 × spawns / (cycle + 8 s channel change)`. The channel-change time is `LAP_TUNING.channelChangeSeconds` in the extractor, and the UI doesn't expose it.
- **share:** the mob's spawn points ÷ all spawn points on the map, with hidden spawns left out. It is the strongest term because every other mob is a kill you didn't come for.
- **shared:** the number of other mobs whose own best map is this map, leaving out mobs that act as bosses ([training_suggestions.md](training_suggestions.md#mobs-that-act-as-bosses)). "Best map" is judged by the same score without this bonus. Maps that suit several mobs at once are worth more.
- **reachable:** whether a player can walk to the map from a town (see below). Unreachable maps keep 5% of their score, which in practice ranks them last.
- **spawn-rate factor:** comes from the active server profile's `systems.spawnRate` rule (see below).

The extractor works out kills/min, stops, spawn counts, the shortest refill timer and reachability (`packages/extractor/src/grind/`) and stores them in `map_mob_grind`. The score, the `shared` count and the percentages are computed at query time in `@scrolled/game-db` (`db/queries/grind.ts`, `domain/grindScore.ts`), so the formula and the spawn-rate rule can change without re-extracting. A mob that only comes out of another spawn on a map, such as a box, is listed on that map and the map is listed on the mob's page.

## Reachability

A breadth-first search over portals, starting from every `info/town` map:

- **Excluded seeds:** the one-way starter island (ids below 100000000).
- **Never entered:** the 90–99xxxxxxx blocks, which hold event, quest and instance maps, even through an ordinary portal.
- **On foot:** a portal only counts if the walk graph can reach it from the portal the player arrived by.
- **Script and target-less portals:** their destination is inferred from the exit portal on the far side that names them.
- **NPC warps:** two are listed by hand because server scripts aren't in the game files. One is a ride boarded from a theme-park map, the other a hideout entered from a town.

## The scale players see

Each row shows a small ring (`ScoreGauge`) that fills to a **percentage of the mob's own best map**, with the number in the middle: the best map is 100%, and a map scoring 82% is about four-fifths as good. Percentages are rounded down, so only the best map shows 100%. Any other map that scores at all shows at least 1%.

The best map's ring looks like the others: the same size and colours, filled all the way round, with a small muted trophy. 100% is the baseline the other maps are measured against, so it isn't highlighted. Every ring is the same size, so a column of them lines up. At row size the ring shows the number alone, because the ring itself reads as a percentage; the larger sizes add a small %.

A relative scale answers the question players actually ask ("where should I farm this?") and stays comparable across mobs. An absolute number would mostly measure how common the mob is. On the map page, each mob's percentage is still relative to that mob's best map, so 100% means "this is the best map for this mob".

**Default order:** "Appears on" on the mob page and "Mobs" on the map page sort by this percentage, best first, once scores are available. The sort control shows "Grind score" so it always matches the order on screen.

**Hover card:** hovering, focusing or tapping the ring shows one plain line: "82% grind score", or "100% grind score · Best map" for the best map. Under it are at most three facts: kills per minute, the share of the map's spawns that are this mob, and "Hard to reach" when there is no walking path from a town. The formula, the shared-best bonus and the spawn-rate rule stay out of the card; this doc covers them.

**Unknown spawn points:** maps that the Monster Book lists for a mob but where the map data has no spawn point get a small icon instead of a score. Hovering the icon explains why there is no score.

## Spawn rate (`info/mobRate`) is a server rule

Public server emulators disagree on what `mobRate` does, so it is a server-profile setting (`systems.spawnRate`) rather than a fixed part of the formula:

| Rule               | Behaviour                                                        | Source                                                                                                                                                                                                                                                                                                                                                                               |
| ------------------ | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ignore` (default) | `mobRate` has no effect                                          | MapleSolaxia, HeavenMS and Cosmic read it into `monsterRate` but never use it: [HeavenMS `MapleMap.java`](https://github.com/ronancpl/HeavenMS/blob/master/src/server/maps/MapleMap.java) (`respawn` / `getNumShouldSpawn`), [solaxia `MapleMap.java#L2018`](https://github.com/martolini/solaxia/blob/0652e9b25dd00a6869f120ebddbbd7a01e5e46e6/src/server/maps/MapleMap.java#L2018) |
| `linear`           | more mobs as `mobRate` rises; the factor is `mobRate`            | MoopleDEV multiplies each respawn pass's budget by `round(mobRate)`: [`MapleMap.java#L1794-L1814`](https://github.com/MapleGits/MoopleDEV/blob/35af31145323439491181fcae678c981e4bdcc4c/src/server/maps/MapleMap.java#L1794-L1814)                                                                                                                                                   |
| `inverse-cap`      | fewer mobs as `mobRate` rises; the factor is `2 / (1 + mobRate)` | OdinMS rev 988 caps the map at `spawnPoints / ((1 + mobRate) / 2)`: [`MapleMap.java#L100-L117`](https://github.com/v3921358/OdinMS-v55-R988/blob/88872ae876e12aea956d25095d1d20ecdf95364f/src/net/sf/odinms/server/maps/MapleMap.java#L100-L117)                                                                                                                                     |

The MapleRoyals-compatible profile uses `linear`. That choice is **fitted to the community guide, not read from server code**, because the server's source isn't public. A linear factor matches the guide best (below).

## Agreement with the guide

These figures compare the score with a community Monster Book guide's hand-picked farming map, on the guide mobs with two or more candidate maps. "Top-1" means the score's best map is one of the guide's picks, and "top-3" means a guide pick is in the score's top three. The scores came from running this code's extraction and query on a local copy of the game files. That data is not in the repository.

| Spawn-rate rule | Guide's own picks (312 mobs) | Single-mob picks (312) | Single-mob, bundles dropped (242) | Top-3, guide's picks |
| --------------- | ---------------------------- | ---------------------- | --------------------------------- | -------------------- |
| `ignore`        | 223 (71.5%)                  | 233 (74.7%)            | 187 (77.3%)                       | 96.2%                |
| `linear`        | **231 (74.0%)**              | **241 (77.2%)**        | **190 (78.5%)**                   | 96.2%                |
| `inverse-cap`   | 213 (68.3%)                  | –                      | –                                 | 95.5%                |

- **Single-mob picks:** where the guide farms several cards on one map but names a separate map for one card alone, that map is the label. Guide lines with no such map are the "bundles".
- **Noise:** one standard error on top-1 is about ±2.5 points.
- **Card families:** fixed the cases where the guide's map holds a mob's box or transforming form rather than the mob itself.
- **`mobTime`:** lowers maps whose spawns refill on long timers.
- **Judging `shared` by the score:** helped where a mob's best map by raw counts was unreachable or slow.

## Known limits

- **Movement model:** one character at base speed, with no class reach. Mobs stand at their spawn point, and climb speed, kill time and respawn are estimates.
- **NPC warps:** only two are known. Any other area reached only by NPC comes out unreachable.
- **Maps the server doesn't use** look like any other map in the game files, so they can still score well.
