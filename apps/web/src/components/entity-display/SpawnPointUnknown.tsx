/** Row marker for a mob/map pair the Monster Book lists but the map data never spawns. */
export function SpawnPointUnknown() {
  return (
    <span
      className="text-muted-foreground italic"
      title="The Monster Book lists this, but the map data has no spawn point for it."
    >
      Spawn point unknown
    </span>
  );
}
