// Orientation adapter for the Sequence Workspace.
//
// The sequence engine consumes the Pitch Orientation Engine's portrait frame
// ("btt" / "ttb"), while matches store the analyst's per-period direction as
// "left" / "right" on the landscape tagging canvas. The Visualization Center
// already resolves the true per-period direction (stored setting → detection
// → sibling half) in `resolveOrientation`; we reuse that single source of
// truth and translate its mirror verdict into the engine's config.
//
// Stored event coordinates are canonical: x=0 is our goal and x=100 is the
// opponent goal, regardless of which side the team occupied on video. The
// Tagging Workspace mirrors only its DISPLAY when the team attacks left and
// inversely maps clicks back into that canonical contract. Therefore analytics
// always consume "btt" after landscape→portrait transpose; the stored match
// direction is used only to project the Sequence Map like the tagging pitch.

import {
  resolveOrientation,
  type AttackDirectionMap,
} from "@/components/matches/maps/map-engine/orient-events";
import type { PeriodOrientationConfig } from "@/lib/pitch-orientation";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";

export interface ResolvedSequenceOrientation {
  config: PeriodOrientationConfig;
  /** period → true when that period's raw coordinates must be mirrored to
   *  draw with our team attacking to the right (same verdict the maps use). */
  mirrored: Map<string, boolean>;
}

export function resolveSequenceOrientation(
  events: readonly OverlayEvent[],
  stored: AttackDirectionMap | null,
): ResolvedSequenceOrientation {
  const mirrored = resolveOrientation(events, stored);
  return {
    mirrored,
    config: {
      firstHalf: "btt",
      secondHalf: "btt",
      extraTimeFirst: "btt",
      extraTimeSecond: "btt",
    },
  };
}
