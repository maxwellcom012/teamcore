// Phase 6C.3 — Football Maps Engine
// Public contract shared by every map plugin. Kept intentionally small: a
// MapDefinition is the only surface a new visualization has to fill in.
// Layers are an internal composition detail (see ./layers/*) and are NOT
// part of this API — plugins can use them, ignore them, or add new ones.

import type { ComponentType } from "react";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import type { RosterPlayer } from "@/components/matches/squad-picker";
import type { MatchEventType } from "@/lib/matches/event-schema";
import type { PitchFrameKey } from "./pitch-frames";

export interface LegendItem {
  label: string;
  color: string;
  shape?: "dot" | "line" | "dashed" | "arrow" | "x" | "goal";
  /** Optional predicate. When present the legend chip becomes interactive:
   *  clicking it hides/shows exactly the events it matches. Presentation
   *  only — it never touches the stored event model. */
  match?: (e: OverlayEvent) => boolean;
}

export type MapCategory =
  | "passing"
  | "attacking"
  | "defensive"
  | "set_pieces"
  | "goalkeeping"
  | "custom";

/** Props the engine hands to every map plugin's render component. */
export interface MapRenderProps {
  /** Events already narrowed by the engine using the map's eventTypes
   *  allow-list AND the shared workspace filters/layers/focus. */
  events: OverlayEvent[];
  roster: Map<string, RosterPlayer>;
  hoveredId: string | null;
  selectedIds: Set<string>;
  bookmarkedIds: Set<string>;
  onHover: (id: string | null) => void;
  onSelect: (id: string, opts?: { additive?: boolean }) => void;
}

/** Everything a map plugin declares. Registered once via `registerMap`. */
export interface MapDefinition {
  id: string;
  title: string;
  description?: string;
  category: MapCategory;
  eventTypes: readonly MatchEventType[];
  legend?: LegendItem[];
  /** Optional presentation-level narrowing applied after the shared
   *  workspace filters + the eventTypes allow-list. Used by derived views
   *  (progressive passes, touches in box, final third entries…) so they can
   *  reuse the exact same tagged events without any new analytics. */
  filter?: (e: OverlayEvent) => boolean;
  /** Optional set-level narrowing applied after `filter`. Used by the shot
   *  map so the pitch draws exactly the attempts the Shooting panel counts
   *  (a goal row folded onto its shot is one attempt, drawn once). */
  dedupe?: (events: OverlayEvent[]) => OverlayEvent[];
  /** Preferred pitch framing (see ./pitch-frames.ts). Presentation only —
   *  it changes how much of the pitch the stage shows, never the data.
   *  Shot / box maps default to "box", GK maps to "half". */
  frame?: PitchFrameKey;
  /** Optional metric specification (see ./viz-spec.ts). Declared fields win
   *  over the central override table and the derived default, so a new event
   *  family can ship a visualization purely through configuration. */
  spec?: Partial<import("./viz-spec").VizSpec>;
  /** Optional numeric controls (see ./map-options.tsx). Presentation only —
   *  they change how much of the filtered event set the map draws. */
  options?: readonly import("./map-options").MapOptionDef[];
  /** Optional choice controls (see ./map-options.tsx). Presentation only. */
  choices?: readonly import("./map-options").MapChoiceDef[];
  render: ComponentType<MapRenderProps>;
}

