// Orientation adapter for the Sequence Workspace.
//
// The sequence engine consumes the Pitch Orientation Engine's portrait frame
// ("btt" / "ttb"), while matches store the analyst's per-period direction as
// "left" / "right" on the landscape tagging canvas. The Visualization Center
// already resolves the true per-period direction (stored setting → detection
// → sibling half) in `resolveOrientation`; we reuse that single source of
// truth and translate its mirror verdict into the engine's config.
//
// Stored event coordinates keep the RAW tagging canvas: when the team attacked
// left in a period, the opponent goal sits near x=0 for that period. The
// Tagging Workspace mirrors only its DISPLAY, and the Visualization Center
// mirrors those periods before every map. Sequence analytics must use the same
// verdict, otherwise a left-attacking half reads every progression backwards
// (thirds, final-third and box entries, progressive actions).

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

/** A mirrored period is tagged top-to-bottom in the engine's normalized frame. */
function dir(mirrored: Map<string, boolean>, period: string): "btt" | "ttb" {
  return mirrored.get(period) ? "ttb" : "btt";
}

export function resolveSequenceOrientation(
  events: readonly OverlayEvent[],
  stored: AttackDirectionMap | null,
): ResolvedSequenceOrientation {
  const mirrored = resolveOrientation(events, stored);
  return {
    mirrored,
    config: {
      firstHalf: dir(mirrored, "first_half"),
      secondHalf: dir(mirrored, "second_half"),
      extraTimeFirst: dir(mirrored, "extra_time_first"),
      extraTimeSecond: dir(mirrored, "extra_time_second"),
    },
  };
}
