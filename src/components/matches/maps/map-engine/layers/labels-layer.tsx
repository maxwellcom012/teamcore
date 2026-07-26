// Player / minute labels rendered next to each event. Off by default; a
// map opts in by including <LabelsLayer /> in its render tree.

import { useLayerContext } from "./layer-context";

export function LabelsLayer({
  field = "player",
  offset = 1.6,
  fontSize = 1.6,
}: {
  field?: "player" | "minute" | "jersey";
  offset?: number;
  fontSize?: number;
}) {
  const { events, roster } = useLayerContext();
  return (
    <g pointerEvents="none">
      {events.map((e) => {
        if (e.x_start == null || e.y_start == null) return null;
        const player = e.player_id ? roster.get(e.player_id) : undefined;
        let text = "";
        if (field === "minute") text = String(e.minute);
        else if (field === "jersey")
          text = player?.jersey_number != null ? `#${player.jersey_number}` : "";
        else text = player?.full_name?.split(" ").slice(-1)[0] ?? "";
        if (!text) return null;
        return (
          <text
            key={e.id}
            x={(e.x_start ?? 0) * 1.5}
            y={(e.y_start ?? 0) - offset}
            fontSize={fontSize}
            textAnchor="middle"
            fill="white"
            stroke="black"
            strokeWidth={0.15}
            paintOrder="stroke"
            fontWeight={600}
          >
            {text}
          </text>
        );
      })}
    </g>
  );
}
