# Mob comparison

The "Compared with nearby monsters" section on a mob page ranks the mob against
monsters near its level. The logic is in `@scrolled/game-db/domain/mobComparison`;
`getMobComparison(mobId, metric)` runs it over the library.

## Who is compared

Membership is decided by rules only. Each one has a one-line reason, and outlier
detection never removes anyone. A mob is in the population when all of these hold:

| Rule                                                               | Why                                                                                                                                                                            |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| EXP > 1 and HP > 1                                                 | 0 and 1 are placeholder values on props and event objects.                                                                                                                     |
| Doesn't act as a boss                                              | Bosses aren't training targets and stretch every band. Decided by behaviour, not the raw flag: see [training_suggestions.md](training_suggestions.md#mobs-that-act-as-bosses). |
| Reachable                                                          | It spawns on a non-event map, or a reachable mob summons it or turns into it when defeated (`mob_summons`, followed transitively).                                             |
| No test, event or region tag in the name                           | These copy a real mob's stats.                                                                                                                                                 |
| Not an exact copy of a lower-id mob (same name, level, HP and EXP) | Copies would count the same mob twice.                                                                                                                                         |
| Not in the 93xxxxx id block                                        | Quest and party-quest instance copies.                                                                                                                                         |

"Spawns on no map" is not used by itself: summoned mobs never spawn on a map. An
unreached mob is left out only because nothing vouches for it, so the UI never
calls it junk.

Clustering (k-means, GMM, DBSCAN) was tried instead of rules and doesn't work:
junk mobs are mostly stat copies of real ones, so stat space can't separate them.

## Level band

Levels are grouped into fixed 5-level brackets: 1–4, 5–9, 10–14, 15–19 and so
on, so every level belongs to exactly one bracket. A mob is compared with its
own bracket; a level 13 mob is compared within Lvl 10–14. Every mob at the same
level therefore gets the same comparison set, and neighbouring pages line up.

When a bracket holds fewer than 25 comparable monsters, the brackets on both
sides are added, one pair at a time, until there are at least 25 (up to six
brackets each side). The label then names the merged range, for example
"Lvl 15–29" for a level 22 mob in a sparse range. The section's rows, legend,
summary sentence and help text all use this same range, and "Show lower/higher
levels" adds one 5-level bracket at a time beyond it.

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
