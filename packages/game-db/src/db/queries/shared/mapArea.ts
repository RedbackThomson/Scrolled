/** World maps that are the parent of another, other than themselves: the overview map. */
export const ROOT_WORLD_MAPS = `SELECT w.id FROM world_maps w
  WHERE w.parent_id IS NULL
    AND EXISTS (SELECT 1 FROM world_maps c WHERE c.parent_id = w.id AND c.id <> w.id)`;

/** Each map's area: the marker on the overview world map that lists it. */
export const MAP_AREA_EXPR = `(SELECT a.marker_id FROM world_map_marker_maps a
  JOIN world_map_markers k ON k.id = a.marker_id
  WHERE a.map_id = maps.id AND k.world_map_id IN (${ROOT_WORLD_MAPS})
  ORDER BY a.marker_id LIMIT 1)`;
