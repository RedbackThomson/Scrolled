# Map grind score

For each map a mob spawns on, a score for how good that map is for farming it. It is shown on the mob page ("Appears on", best map first) and on the map page (next to each mob).

## Formula

```
score = kills/min × spawn-rate factor × share^1.5 × 2^shared × (0.05 if not reachable on foot)
```

- **kills/min**: one closed lap over the mob's spawn points at base speed. The walk graph covers footholds, ropes and ladders, drops, jumps, and portals within the map. Spawns on one floor within attack reach count as one stop. Each kill takes 1 s, and a lap is never counted as shorter than an 8 s respawn. Swim maps move in straight lines.
- **share**: the mob's spawn points ÷ all spawn points on the map, with hidden spawns left out. It is the strongest term because every other mob is a kill you didn't come for.
- **shared**: the number of other non-boss mobs whose own best map, by the simple spawns × share rule, is this map. Maps that suit several mobs at once are worth more.
- **reachable**: whether a player can walk to the map from a town (see below). Unreachable maps keep 5% of their score, which in practice ranks them last.
- **spawn-rate factor**: comes from the active server profile's `systems.spawnRate` rule (see below).

The extractor works out kills/min, stops, spawn counts and reachability (`packages/extractor/src/grind/`) and stores them in `map_mob_grind`. The score, the `shared` count and the ratings are computed at query time in `@scrolled/game-db` (`db/queries/grind.ts`, `domain/grindScore.ts`). That way the formula and the spawn-rate rule can change without re-extracting.

## Reachability

A breadth-first search over portals, starting from every `info/town` map:

- **Excluded seeds:** the one-way starter island (ids below 100000000).
- **Never entered:** the event and instance blocks (90, 91, 92, 93, 97, 98 and 99 xxxxxxx), even through an ordinary portal.
- **On foot:** a portal only counts if the walk graph can reach it from the portal the player arrived by.
- **Script and target-less portals:** their destination is inferred from the exit portal on the far side that names them.
- **NPC warps:** two are listed by hand because server scripts aren't in the game files. One is a ride boarded from a theme-park map, the other a hideout entered from a town.

## The scale players see

The badge shows **0–100 relative to the mob's own best map**. It is rounded down, so only the best map shows 100. That map also gets a trophy and the "Best map to grind" title. Any other map that scores at all shows at least 1.

A relative scale answers the question players actually ask ("where should I farm this?") and stays comparable across mobs. An absolute number would mostly measure how common the mob is. On the map page, each mob's rating is still relative to that mob's best map, so 100 means "this is the best map for this mob".

Hovering or focusing the badge shows the inputs: kills per minute, share of spawns, spawn rate (when the map's `mobRate` isn't 1), how many other mobs this is the best map for, and whether the map is reachable on foot.

## Spawn rate (`info/mobRate`) is a server rule

Public server emulators disagree on what `mobRate` does, so it is a server-profile setting (`systems.spawnRate`) rather than a fixed part of the formula:

| Rule               | Behaviour                                                        | Source                                                                                                                                                                                                                                                                                                                                                                               |
| ------------------ | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ignore` (default) | `mobRate` has no effect                                          | MapleSolaxia, HeavenMS and Cosmic read it into `monsterRate` but never use it: [HeavenMS `MapleMap.java`](https://github.com/ronancpl/HeavenMS/blob/master/src/server/maps/MapleMap.java) (`respawn` / `getNumShouldSpawn`), [solaxia `MapleMap.java#L2018`](https://github.com/martolini/solaxia/blob/0652e9b25dd00a6869f120ebddbbd7a01e5e46e6/src/server/maps/MapleMap.java#L2018) |
| `linear`           | more mobs as `mobRate` rises; the factor is `mobRate`            | MoopleDEV multiplies each respawn pass's budget by `round(mobRate)`: [`MapleMap.java#L1794-L1814`](https://github.com/MapleGits/MoopleDEV/blob/35af31145323439491181fcae678c981e4bdcc4c/src/server/maps/MapleMap.java#L1794-L1814)                                                                                                                                                   |
| `inverse-cap`      | fewer mobs as `mobRate` rises; the factor is `2 / (1 + mobRate)` | OdinMS rev 988 caps the map at `spawnPoints / ((1 + mobRate) / 2)`: [`MapleMap.java#L100-L117`](https://github.com/v3921358/OdinMS-v55-R988/blob/88872ae876e12aea956d25095d1d20ecdf95364f/src/net/sf/odinms/server/maps/MapleMap.java#L100-L117)                                                                                                                                     |

The MapleRoyals-compatible profile uses `linear`. That choice is **fitted to the community guide, not read from server code**, because the server's source isn't public. A linear factor matches the guide best (below).

## Agreement with the guide

These figures compare the score with a community Monster Book guide's hand-picked farming map, on the 308 guide mobs that have two or more candidate maps. "Top-1" means the score's best map is one of the guide's picks, and "top-3" means a guide pick is in the score's top three. The scores came from running this code's extraction and query on a local copy of the game files. That data is not in the repository.

| Spawn-rate rule | Top-1                 | Top-3 |
| --------------- | --------------------- | ----- |
| `ignore`        | 220 / 308 (71.4%)     | 95.8% |
| `linear`        | **223 / 308 (72.4%)** | 95.5% |
| `inverse-cap`   | 213 / 308 (69.2%)     | 95.5% |

Keeping players out of the instance blocks gains one mob (Hogul), whose best map had been a quest instance. One standard error on top-1 is about ±2.7 points, so `ignore` and `linear` are within noise of each other, and `inverse-cap` is clearly worse.

## Known limits

- **Movement model:** one character at base speed, with no class reach. Mobs stand at their spawn point, and climb speed, kill time and respawn are estimates.
- **NPC warps:** only two are known. Any other area reached only by NPC comes out unreachable.
- **Maps the server doesn't use** look like any other map in the game files, so they can still score well.
