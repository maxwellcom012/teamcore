// Distribution length filter — short / long split for goalkeeper and
// set-piece deliveries.
//
// Presentation only: the split is measured from the two coordinates the
// analyst already tagged (start -> end), it invents no metric and stores
// nothing. Events tagged without an end point are only shown under "All", so
// a missing coordinate is never counted as a short delivery.

import { useMemo, type ReactNode } from "react";
import { LayerContext, useLayerContext } from "./layer-context";
import { eventLength, isLongDelivery, LONG_DELIVERY } from "../pitch-geometry";
import { useMapChoice, type MapChoiceDef } from "../map-options";

// The threshold and the length class live in pitch-geometry so the team-level
// analysis and these map layers can never drift apart.
export { LONG_DELIVERY, isLongDelivery };

export const DISTRIBUTION_LENGTH_CHOICE: MapChoiceDef = {
  key: "dist_length",
  label: "Length",
  choices: [
    { value: "all", label: "All" },
    { value: "short", label: "Short" },
    { value: "long", label: "Long" },
  ],
  default: "all",
};

export function isLongDelivery(len: number | null): boolean | null {
  return len == null ? null : len >= LONG_DELIVERY;
}

/** Wraps layers in a narrowed context matching the selected length. */
export function DistributionLengthFilter({ children }: { children: ReactNode }) {
  const ctx = useLayerContext();
  const mode = useMapChoice(DISTRIBUTION_LENGTH_CHOICE.key, DISTRIBUTION_LENGTH_CHOICE.default);
  const events = useMemo(() => {
    if (mode === "all") return ctx.events;
    return ctx.events.filter((e) => {
      const long = isLongDelivery(eventLength(e));
      if (long == null) return false; // no end point tagged — not classifiable
      return mode === "long" ? long : !long;
    });
  }, [ctx.events, mode]);
  const value = useMemo(() => ({ ...ctx, events }), [ctx, events]);
  return <LayerContext.Provider value={value}>{children}</LayerContext.Provider>;
}
