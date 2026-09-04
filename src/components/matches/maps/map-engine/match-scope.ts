// The single filtered + oriented match scope every visualization consumes.
//
// Pipeline (one pass, one place):
//   raw tagged events
//     -> orientEvents()      attacking direction normalized ("we attack right")
//     -> applyWorkspace()    shared layers / filters / focus mode
//     = MatchScope.events    the ONLY array maps, panels and reports read
//
// Per-visualization narrowing then happens through `selectMapEvents`, so a
// map can never see an event that is outside the scope, from a filtered-out
// half, or counted twice.

import { useMemo } from "react";
import { applyWorkspace } from "@/components/matches/tagging/event-filters";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import type { WorkspaceState } from "@/components/matches/tagging/workspace-store";
import type { RosterPlayer } from "@/components/matches/squad-picker";
import {
  ORIENTED_PERIODS,
  orientEvents,
  resolveOrientationDetail,
  type AttackDirectionMap,
} from "./orient-events";

export interface MatchScope {
  /** Direction-normalized, workspace-filtered events. Source of truth. */
  events: OverlayEvent[];
  /** Direction-normalized events before the workspace filters (denominator). */
  oriented: OverlayEvent[];
  /** Raw tagged events, untouched — used only for orientation reporting. */
  raw: readonly OverlayEvent[];
  byId: Map<string, OverlayEvent>;
  roster: Map<string, RosterPlayer>;
  /** Periods actually present in the tagged data, in match order. */
  periods: string[];
  direction: AttackDirectionMap;
  directionDetail: ReturnType<typeof resolveOrientationDetail>;
}

export function buildMatchScope(
  raw: readonly OverlayEvent[],
  direction: AttackDirectionMap,
  ws: WorkspaceState,
  roster: readonly RosterPlayer[],
): MatchScope {
  const rosterMap = new Map(roster.map((r) => [r.id, r]));
  const oriented = orientEvents(raw as OverlayEvent[], direction);
  const events = applyWorkspace(oriented, ws, rosterMap);
  const present = new Set(raw.map((e) => e.period).filter(Boolean) as string[]);
  return {
    events,
    oriented,
    raw,
    byId: new Map(oriented.map((e) => [e.id, e])),
    roster: rosterMap,
    periods: ORIENTED_PERIODS.filter((p) => present.has(p)),
    direction,
    directionDetail: resolveOrientationDetail(raw as OverlayEvent[], direction),
  };
}

export function useMatchScope(
  raw: readonly OverlayEvent[],
  direction: AttackDirectionMap,
  ws: WorkspaceState,
  roster: readonly RosterPlayer[],
): MatchScope {
  return useMemo(
    () => buildMatchScope(raw, direction, ws, roster),
    [raw, direction, ws, roster],
  );
}
