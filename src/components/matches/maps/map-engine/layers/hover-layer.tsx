// Floating hover card, re-uses the tagging module's implementation so the
// visual style stays identical to the workspace pitch overlay.

import { EventHoverCard } from "@/components/matches/tagging/event-hover-card";
import { useLayerContext } from "./layer-context";

export function HoverLayer() {
  const { events, hoveredId, roster } = useLayerContext();
  const ev = hoveredId ? events.find((e) => e.id === hoveredId) : null;
  if (!ev || ev.x_start == null || ev.y_start == null) return null;
  return <EventHoverCard event={ev} x={ev.x_start} y={ev.y_start} roster={roster} />;
}
