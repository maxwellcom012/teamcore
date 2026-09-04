// Centralized visualization metric specification.
//
// Every visualization in the Match Visualization Center declares — in one
// place — what it consumes and what it produces. Nothing here computes a
// metric or touches stored data: a spec is metadata used to
//   * derive the shared validation rules (see ./viz-validate.ts),
//   * document what a map means without reading its render function,
//   * let a future event family (e.g. dedicated goalkeeper events) plug a new
//     visualization in through configuration instead of a page rewrite.
//
// A map that declares nothing still gets a sane spec through `deriveSpec`, so
// registering a new plugin never breaks the architecture.

import { EVENT_DEF_MAP } from "@/lib/matches/event-schema";
import type { MapDefinition } from "./map-types";

/** How the numbers a visualization produces should be read. */
export type VizMetricKind = "count" | "percentage" | "rate" | "derived";

/** Which coordinates the visualization needs in order to be meaningful. */
export type VizSpatial =
  | "none" // no coordinate needed (e.g. tabular views)
  | "start" // origin point only
  | "end" // destination point only
  | "both" // a two-point action (arrow)
  | "touch"; // the drawn point: end when present, otherwise start

/** How success is decided for the events a visualization shows. */
export type VizOutcome =
  | "none" // outcome is not part of the reading
  | "binary" // successful / unsuccessful
  | "shot" // goal / on target / off target / blocked taxonomy
  | "duel"; // won / lost

/** Whose actions the visualization is about. Analysis is our team only;
 *  "against_us" means opponent-tagged situations conceded by us. */
export type VizScope = "own" | "against_us" | "mixed";

export interface VizSpec {
  /** Event families (taxonomy categories) the visualization consumes. */
  families: readonly string[];
  /** Exact event types, mirrored from the map definition. */
  eventTypes: readonly string[];
  outcome: VizOutcome;
  spatial: VizSpatial;
  /** True when an event without a player is meaningless for this view. */
  requiresPlayer: boolean;
  /** True when the view cannot work without video timestamps. No current
   *  visualization requires them — clips are opt-in per event. */
  requiresVideo: boolean;
  metricKind: VizMetricKind;
  scope: VizScope;
  /** Human sentence used by the panel/report to describe the view. */
  summary?: string;
}

/** Explicit overrides. Only fields that differ from the derived default. */
const SPEC_OVERRIDES: Record<string, Partial<VizSpec>> = {
  "pass-map": { spatial: "both", outcome: "binary", metricKind: "percentage" },
  "pass-network-map": { spatial: "both", metricKind: "derived", requiresPlayer: true },
  "key-passes-map": { spatial: "both", outcome: "binary" },
  "progressive-passes-map": { spatial: "both", outcome: "binary", metricKind: "derived" },
  "long-passes-map": { spatial: "both", outcome: "binary" },
  "crosses-map": { spatial: "both", outcome: "binary" },
  "through-balls-map": { spatial: "both", outcome: "binary" },
  "final-third-entries-map": { spatial: "both", metricKind: "derived" },
  "shot-map": { spatial: "start", outcome: "shot", metricKind: "percentage" },
  "attacking-heat-map": { spatial: "touch", metricKind: "derived" },
  "heat-map": { spatial: "touch", metricKind: "derived" },
  "touches-in-box-map": { spatial: "touch", metricKind: "count" },
  "attacking-channels-map": { spatial: "start", metricKind: "derived" },
  "defensive-channels-map": { spatial: "start", metricKind: "derived", scope: "mixed" },
  "box-entry-channels-map": { spatial: "both", metricKind: "derived" },
  "dribbles-map": { spatial: "both", outcome: "binary", metricKind: "percentage" },
  "duels-map": { spatial: "start", outcome: "duel", metricKind: "percentage" },
  "ball-recoveries-map": { spatial: "start" },
  "ball-losses-map": { spatial: "start" },
  "defensive-actions-map": { spatial: "start", outcome: "binary", metricKind: "percentage" },
  "tackles-map": { spatial: "start", outcome: "binary", metricKind: "percentage" },
  "interceptions-map": { spatial: "start" },
  "clearances-map": { spatial: "start" },
  "conceded-goals-map": { spatial: "start", scope: "against_us" },
  "conceded-channels-map": { spatial: "start", scope: "against_us", metricKind: "derived" },
  "concession-causes-map": { spatial: "start", scope: "against_us", metricKind: "derived" },
  "goalkeeper-actions-map": { spatial: "start", requiresPlayer: false },
  "gk-distribution-map": { spatial: "both", outcome: "binary", metricKind: "percentage" },
  "saves-map": { spatial: "start" },
  "set-pieces-map": { spatial: "start" },
  "corners-map": { spatial: "both" },
  "free-kicks-map": { spatial: "start" },
  "throw-ins-map": { spatial: "both" },
  "goal-kicks-map": { spatial: "both", outcome: "binary", metricKind: "percentage" },
};

/** Conservative default for any map that has not declared a spec. */
export function deriveSpec(def: MapDefinition): VizSpec {
  const families = [
    ...new Set(
      (def.eventTypes as readonly string[]).map((t) => EVENT_DEF_MAP[t]?.category ?? "other"),
    ),
  ];
  return {
    families,
    eventTypes: def.eventTypes as readonly string[],
    outcome: "none",
    spatial: "start",
    requiresPlayer: false,
    requiresVideo: false,
    metricKind: "count",
    scope: "own",
    summary: def.description,
  };
}

const cache = new Map<string, VizSpec>();

/** The spec for a visualization: declared on the plugin, then the central
 *  override table, then the derived default. Cached per definition id. */
export function vizSpec(def: MapDefinition): VizSpec {
  const hit = cache.get(def.id);
  if (hit) return hit;
  const spec: VizSpec = {
    ...deriveSpec(def),
    ...(SPEC_OVERRIDES[def.id] ?? {}),
    ...(def.spec ?? {}),
    eventTypes: def.eventTypes as readonly string[],
  };
  cache.set(def.id, spec);
  return spec;
}

/** Test/HMR helper — drops memoized specs. */
export function resetVizSpecCache(): void {
  cache.clear();
}
