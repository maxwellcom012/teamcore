// Orientation adapter for the Sequence Workspace.
//
// The sequence engine consumes the Pitch Orientation Engine's portrait frame
// ("btt" / "ttb"), while matches store the analyst's per-period direction as
// "left" / "right" on the landscape tagging canvas. The Visualization Center
// already resolves the true per-period direction (stored setting → detection
// → sibling half) in `resolveOrientation`; we reuse that single source of
// truth and translate its mirror verdict into the engine's config.
//
// Frame math: the engine transposes landscape → portrait internally
// (x → y). Attacking "right" on the landscape canvas therefore means
// attacking toward portrait y = 100, i.e. "btt"; "left" means "ttb".
// `resolveOrientation` reports mirror=true exactly when we attacked left.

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
  const dir = (period: string, fallback: "btt" | "ttb"): "btt" | "ttb" => {
    const m = mirrored.get(period);
    if (m == null) return fallback;
    return m ? "ttb" : "btt";
  };
  return {
    mirrored,
    config: {
      firstHalf: dir("first_half", "btt"),
      // Halves always swap — the safe default when a half has no evidence.
      secondHalf: dir("second_half", "ttb"),
      extraTimeFirst: dir("extra_time_first", "btt"),
      extraTimeSecond: dir("extra_time_second", "ttb"),
    },
  };
}
