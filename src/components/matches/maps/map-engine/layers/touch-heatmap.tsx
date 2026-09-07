// Touch heatmap — the density layer plus the analyst-facing family toggle
// (Touches / Possession actions / Attacking touches).
//
// Presentation only: the toggle narrows the events the engine already filtered
// (period, player, team) using the existing tagging taxonomy — it never
// invents event families and never touches stored data.

import { useMemo } from "react";
import { LayerContext, useLayerContext } from "./layer-context";
import { DensityHeatmapLayer } from "./density-heatmap-layer";
import { useMapChoice, type MapChoiceDef } from "../map-options";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import {
  isAttackingAction,
  isCreativeAction,
  isPossessionAction,
} from "@/lib/matches/action-taxonomy";

/** Declared by heatmap maps so the workspace renders the toggle. */
export const TOUCH_FAMILY_CHOICE: MapChoiceDef = {
  key: "heat_family",
  label: "Show",
  choices: [
    { value: "touches", label: "Touches" },
    { value: "possession", label: "Possession actions" },
    { value: "attacking", label: "Attacking actions" },
    { value: "creative", label: "Chance-creating actions" },
  ],
  default: "touches",
};

// Families come from the ONE shared taxonomy, so the heat maps, the channel
// maps and the metrics all draw the same events.
function inFamily(e: OverlayEvent, family: string): boolean {
  if (family === "possession") return isPossessionAction(e);
  if (family === "attacking") return isAttackingAction(e);
  if (family === "creative") return isCreativeAction(e);
  return true;
}

/**
 * Shared touch-family narrowing so every heatmap surface (map stage and the
 * analysis wall) uses exactly the same event families. Presentation only.
 */
export function filterTouchFamily(
  events: readonly OverlayEvent[],
  family: string,
): OverlayEvent[] {
  return family === "touches"
    ? [...events]
    : events.filter((e) => inFamily(e, family));
}

export function TouchHeatmapLayer({ bandwidthM = 6 }: { bandwidthM?: number }) {
  const ctx = useLayerContext();
  const family = useMapChoice(TOUCH_FAMILY_CHOICE.key, TOUCH_FAMILY_CHOICE.default);
  const events = useMemo(
    () => (family === "touches" ? ctx.events : ctx.events.filter((e) => inFamily(e, family))),
    [ctx.events, family],
  );
  const value = useMemo(() => ({ ...ctx, events }), [ctx, events]);
  return (
    <LayerContext.Provider value={value}>
      <DensityHeatmapLayer anchor="touch" bandwidthM={bandwidthM} />
    </LayerContext.Provider>
  );
}
