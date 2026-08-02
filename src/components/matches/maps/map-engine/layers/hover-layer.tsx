// Floating hover card, re-uses the tagging module's implementation so the
// visual style stays identical to the workspace pitch overlay.
// Positions itself against the current viewport (and its upright rotation for
// cropped framings) so the card follows the marker on every framing.

import { EventHoverCard } from "@/components/matches/tagging/event-hover-card";
import { useLayerContext } from "./layer-context";
import { useMapViewport } from "../map-viewport";
import { isPortraitRect } from "../pitch-frames";

export function HoverLayer() {
  const { events, hoveredId, roster } = useLayerContext();
  const { view, base } = useMapViewport();
  const ev = hoveredId ? events.find((e) => e.id === hoveredId) : null;
  if (!ev || ev.x_start == null || ev.y_start == null) return null;

  // Marker position in the shared 150 x 100 user space.
  const ux = ev.x_start * 1.5;
  const uy = ev.y_start;
  const portrait = isPortraitRect(base);
  const pctX = portrait ? ((uy - view.y) / view.h) * 100 : ((ux - view.x) / view.w) * 100;
  const pctY = portrait
    ? ((view.x + view.w - ux) / view.w) * 100
    : ((uy - view.y) / view.h) * 100;

  return <EventHoverCard event={ev} x={pctX} y={pctY} roster={roster} />;
}
