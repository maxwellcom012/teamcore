// Shared context provided by <MapFrame> to every internal layer. Layers
// are ordinary React components that read this context and render SVG
// nodes; a map's `render` composes them in whatever order it needs.
//
// Layers do NOT calculate statistics — they only draw. Anything that would
// require aggregation lives in a future analytics phase.

import { createContext, useContext } from "react";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import type { RosterPlayer } from "@/components/matches/squad-picker";

export interface LayerContextValue {
  events: OverlayEvent[];
  roster: Map<string, RosterPlayer>;
  hoveredId: string | null;
  selectedIds: Set<string>;
  bookmarkedIds: Set<string>;
  onHover: (id: string | null) => void;
  onSelect: (id: string, opts?: { additive?: boolean }) => void;
}

export const LayerContext = createContext<LayerContextValue | null>(null);

export function useLayerContext(): LayerContextValue {
  const v = useContext(LayerContext);
  if (!v) throw new Error("Layer must be used inside <MapFrame>");
  return v;
}
