// Bookmark ring layer — dashed gold ring for events flagged as bookmarks
// in the shared workspace store.

import { useLayerContext } from "./layer-context";

export function BookmarksLayer() {
  const { events, bookmarkedIds } = useLayerContext();
  if (!bookmarkedIds.size) return null;
  return (
    <g pointerEvents="none">
      {events.map((e) => {
        if (!bookmarkedIds.has(e.id) || e.x_start == null || e.y_start == null) return null;
        return (
          <circle
            key={e.id}
            cx={(e.x_start ?? 0) * 1.5}
            cy={e.y_start}
            r={2.3}
            fill="none"
            stroke="#eab308"
            strokeWidth={0.45}
            strokeDasharray="0.6 0.6"
          />
        );
      })}
    </g>
  );
}
