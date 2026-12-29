# Mob comparison

The "Compared with nearby monsters" section on a mob page ranks the mob against
monsters near its level. The logic is in `@scrolled/game-db/domain/mobComparison`;
`getMobComparison(mobId, metric)` runs it over the library.

## Who is compared

Membership is decided by rules only. Each one has a one-line reason, and outlier
detection never removes anyone. A mob is in the population when all of these hold:

| Rule                                                               | Why                                                                                                                                |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| EXP > 1 and HP > 1                                                 | 0 and 1 are placeholder values on props and event objects.                                                                         |
| Not a boss                                                         | Bosses aren't training targets and stretch every band.                                                                             |
| Reachable                                                          | It spawns on a non-event map, or a reachable mob summons it or turns into it when defeated (`mob_summons`, followed transitively). |
| No test, event or region tag in the name                           | These copy a real mob's stats.                                                                                                     |
| Not an exact copy of a lower-id mob (same name, level, HP and EXP) | Copies would count the same mob twice.                                                                                             |
| Not in the 93xxxxx id block                                        | Quest and party-quest instance copies.                                                                                             |

"Spawns on no map" is not used by itself: summoned mobs never spawn on a map. An
unreached mob is left out only because nothing vouches for it, so the UI never
calls it junk.

Clustering (k-means, GMM, DBSCAN) was tried instead of rules and doesn't work:
junk mobs are mostly stat copies of real ones, so stat space can't separate them.

## Level band

Each mob is compared with the population within ±5 levels, widened in steps of
5 until there are at least 25 peers (capped at ±30). A local band tracks the
level curve better than a global fit and is easier to explain ("than X% of
monsters near its level"). The section names the band it used.

## Score, verdict and oddities

- **Percentile:** the share of the band the mob beats, in the metric's better
  direction, leaving out the mob itself and oddities.
- **Verdict:** ≥ 90 much better, ≥ 70 better, 31–69 average, 11–30 worse,
  ≤ 10 much worse.
- **z-score:** on log10 of the metric, against the band's mean and standard
  deviation.
  - **Oddity:** z < −3, or z > 3 with HP under a tenth of the band's median.
    These are objective mobs and props. They stay on the chart as hollow rings,
    aren't ranked, and are left out of every percentile.
  - **Unusually rewarding:** z > 3 with ordinary HP. A real mob that pays well;
    it stays in comparisons and gets a badge on its own page.
- Status is computed per metric, so a prop with an ordinary EXP value only
  stands out on EXP per HP.

The HP cut was fitted on a small set of outliers from one dataset. Recheck it if
another dataset flags real mobs as oddities.
