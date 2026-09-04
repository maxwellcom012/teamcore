// Development-time validation for every visualization.
//
// Runs only when import.meta.env.DEV is true (and inside tests, which call the
// pure function directly). It never mutates or drops data — a visualization
// keeps rendering exactly what it rendered before; problems are reported to
// the console so they get fixed at the source instead of silently producing a
// misleading pitch.

import { useEffect } from "react";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import type { MapDefinition } from "./map-types";
import type { MatchScope } from "./match-scope";
import { vizSpec, type VizSpec } from "./viz-spec";

export type VizIssueCode =
  | "not_finite" // NaN / Infinity in a coordinate or clock field
  | "coord_out_of_range" // outside the normalized 0-100 space
  | "missing_geometry" // spec needs a point the event does not have
  | "outside_scope" // event is not part of the shared match scope
  | "wrong_period" // period filtered out by the workspace
  | "duplicate_event" // the same event id counted twice
  | "type_not_declared" // event type outside the map's declared families
  | "missing_player" // spec requires a player and the event has none
  | "missing_video"; // spec requires video timestamps

export interface VizIssue {
  code: VizIssueCode;
  message: string;
  eventIds: string[];
}

const finite = (v: number | null | undefined): boolean =>
  v == null || (typeof v === "number" && Number.isFinite(v));
const inRange = (v: number | null | undefined): boolean => v == null || (v >= -0.5 && v <= 100.5);

function needsStart(spec: VizSpec): boolean {
  return spec.spatial === "start" || spec.spatial === "both";
}
function needsEnd(spec: VizSpec): boolean {
  return spec.spatial === "end" || spec.spatial === "both";
}

/** Pure validation — safe to call from tests. */
export function validateVisualization(
  def: MapDefinition,
  events: readonly OverlayEvent[],
  scope?: Pick<MatchScope, "byId"> & { periods?: string[]; allowedPeriods?: string[] },
): VizIssue[] {
  const spec = vizSpec(def);
  const declared = new Set<string>(spec.eventTypes);
  const issues: VizIssue[] = [];
  const bucket = new Map<VizIssueCode, string[]>();
  const push = (code: VizIssueCode, id: string) => {
    const arr = bucket.get(code) ?? [];
    if (arr.length < 25) arr.push(id);
    bucket.set(code, arr);
  };

  const seen = new Set<string>();
  for (const e of events) {
    if (seen.has(e.id)) push("duplicate_event", e.id);
    seen.add(e.id);

    if (
      !finite(e.x_start) ||
      !finite(e.y_start) ||
      !finite(e.x_end) ||
      !finite(e.y_end) ||
      !Number.isFinite(e.minute) ||
      !Number.isFinite(e.second)
    ) {
      push("not_finite", e.id);
    }
    if (!inRange(e.x_start) || !inRange(e.y_start) || !inRange(e.x_end) || !inRange(e.y_end)) {
      push("coord_out_of_range", e.id);
    }
    if (needsStart(spec) && (e.x_start == null || e.y_start == null)) push("missing_geometry", e.id);
    if (needsEnd(spec) && (e.x_end == null || e.y_end == null)) push("missing_geometry", e.id);
    if (spec.spatial === "touch" && e.x_start == null && e.x_end == null)
      push("missing_geometry", e.id);
    if (declared.size > 0 && !declared.has(e.event_type)) push("type_not_declared", e.id);
    if (spec.requiresPlayer && !e.player_id) push("missing_player", e.id);
    if (spec.requiresVideo && e.video_start_ms == null) push("missing_video", e.id);
    if (scope && !scope.byId.has(e.id)) push("outside_scope", e.id);
    if (
      scope?.allowedPeriods &&
      scope.allowedPeriods.length > 0 &&
      e.period &&
      !scope.allowedPeriods.includes(e.period)
    ) {
      push("wrong_period", e.id);
    }
  }

  const MESSAGES: Record<VizIssueCode, string> = {
    not_finite: "non-finite coordinate or clock value",
    coord_out_of_range: "coordinate outside the normalized 0-100 pitch space",
    missing_geometry: "event lacks the point this visualization needs",
    outside_scope: "event is not part of the shared match scope",
    wrong_period: "event belongs to a period excluded by the current filters",
    duplicate_event: "event counted more than once",
    type_not_declared: "event type outside the visualization's declared families",
    missing_player: "visualization requires a player and none is tagged",
    missing_video: "visualization requires video timestamps and none exist",
  };

  for (const [code, ids] of bucket) {
    issues.push({ code, message: MESSAGES[code], eventIds: ids });
  }
  return issues;
}

const warned = new Set<string>();

/** Dev-only hook: warns once per map + issue code. No-op in production. */
export function useVizValidation(
  def: MapDefinition | undefined,
  events: readonly OverlayEvent[],
  scope: MatchScope | undefined,
  allowedPeriods?: string[],
): void {
  useEffect(() => {
    if (!import.meta.env.DEV || !def) return;
    const issues = validateVisualization(
      def,
      events,
      scope ? { byId: scope.byId, allowedPeriods } : undefined,
    );
    for (const issue of issues) {
      const key = `${def.id}:${issue.code}`;
      if (warned.has(key)) continue;
      warned.add(key);
      // eslint-disable-next-line no-console
      console.warn(
        `[viz:${def.id}] ${issue.message} (${issue.eventIds.length}+ events)`,
        issue.eventIds,
      );
    }
  }, [def, events, scope, allowedPeriods]);
}
