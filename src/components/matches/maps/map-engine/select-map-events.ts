// Single source of truth for narrowing an event array to one visualization.
//
// Before this module the same three steps (event-type allow-list, the map's
// own presentation filter, an extra predicate for legend toggles) were
// re-implemented in the Visualization Center, the Match Report dialog and the
// player self-service maps — three places that could drift apart and report
// different counts for the same map. Everything now calls `selectMapEvents`.

import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import type { MapDefinition } from "./map-types";

/** Narrow `events` to exactly what `def` draws. Pure, no allocation beyond
 *  the resulting array; the input array is never mutated. */
export function selectMapEvents(
  events: readonly OverlayEvent[],
  def: Pick<MapDefinition, "eventTypes" | "filter" | "dedupe">,
  extra?: (e: OverlayEvent) => boolean,
): OverlayEvent[] {
  const allowed =
    def.eventTypes.length > 0 ? new Set<string>(def.eventTypes as readonly string[]) : null;
  const out: OverlayEvent[] = [];
  for (const e of events) {
    if (allowed && !allowed.has(e.event_type)) continue;
    if (def.filter && !def.filter(e)) continue;
    if (extra && !extra(e)) continue;
    out.push(e);
  }
  return def.dedupe ? def.dedupe(out) : out;
}

/** Per-map counts for pickers/toolbars, computed from one shared scope. */
export function countEventsByMap(
  events: readonly OverlayEvent[],
  defs: readonly MapDefinition[],
): Map<string, number> {
  const out = new Map<string, number>();
  for (const def of defs) out.set(def.id, selectMapEvents(events, def).length);
  return out;
}
