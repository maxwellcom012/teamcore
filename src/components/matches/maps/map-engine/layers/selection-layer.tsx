// Selection ring layer — visually highlights events currently in the
// workspace multi-selection set (Ctrl/Cmd-click on any map or timeline).

import { useLayerContext } from "./layer-context";

export function SelectionLayer() {
  const { events, selectedIds } = useLayerContext();
  if (!selectedIds.size) return null;
  return (
    <g pointerEvents="none">
      {events.map((e) => {
        if (!selectedIds.has(e.id) || e.x_start == null || e.y_start == null) return null;
        return (
          <circle
            key={e.id}
            cx={(e.x_start ?? 0) * 1.5}
            cy={e.y_start}
            r={2.8}
            fill="none"
            stroke="#3b82f6"
            strokeWidth={0.45}
          />
        );
      })}
    </g>
  );
}
