// Scope model for analytics results. A single metric implementation can be
// evaluated against different scopes (team, player, unit, match, possession)
// without rewriting the metric. Today's metrics return an aggregate MetricResult
// (implicitly MATCH/TEAM scope); this model lets future metrics or wrappers
// emit per-scope results without breaking the existing contract.

export type MetricScopeType =
  | "MATCH"
  | "TEAM"
  | "OPPONENT"
  | "UNIT" // e.g. defensive line, midfield block
  | "PLAYER"
  | "POSSESSION"
  | "SEGMENT" // half, clip, custom bounded window
  | "CUSTOM";

export interface MetricScope {
  type: MetricScopeType;
  // Stable identifier for this scope instance (e.g. player id, unit id,
  // possession id, segment id). Optional for singleton scopes like MATCH.
  id?: string;
  label?: string;
  // Free-form scope metadata (e.g. { unit: "midfield", players: [...] }).
  meta?: Record<string, unknown>;
}

// Convenience constructors — pure, no runtime dependencies.
export const MatchScope = (): MetricScope => ({ type: "MATCH" });
export const TeamScope = (id?: string, label?: string): MetricScope => ({
  type: "TEAM",
  id,
  label,
});
export const OpponentScope = (id?: string, label?: string): MetricScope => ({
  type: "OPPONENT",
  id,
  label,
});
export const PlayerScope = (id: string, label?: string): MetricScope => ({
  type: "PLAYER",
  id,
  label,
});
export const UnitScope = (id: string, label?: string): MetricScope => ({ type: "UNIT", id, label });
export const PossessionScope = (id: string, label?: string): MetricScope => ({
  type: "POSSESSION",
  id,
  label,
});
export const SegmentScope = (id: string, label?: string): MetricScope => ({
  type: "SEGMENT",
  id,
  label,
});
