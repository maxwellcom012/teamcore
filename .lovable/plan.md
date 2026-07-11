# Phase 3B — Squad Performance Intelligence

Read-only, advisory squad dashboard that composes existing analytics. No schema, RLS, permission, or write changes.

## New server function

`src/lib/intelligence.functions.ts` — add `getSquadIntelligence()` (server fn, `requireSupabaseAuth`, same permission set as `getSquadAvailabilityDashboard`). One batched pass, reusing the same aggregate queries already used by the availability dashboard (players, latest `player_availability`, active/recovering `injuries`, recent `corrective_assignments`, 7d `wellness_submissions`, 28d `srpe_submissions`, wellness thresholds). No per-player fan-out.

Returns:

```ts
type SquadInsight = {
  id: string;                 // stable key, e.g. "load.high_acwr"
  category: "load" | "wellness" | "injury" | "corrective" | "availability";
  severity: "info" | "warning" | "critical";
  message: string;            // deterministic, human-readable
};

type SquadIntelligence = {
  generated_at: string;
  totals: { players: number; available: number; monitor: number; limited: number; unavailable: number };
  readiness: { squad_readiness_score: number; availability_rate: number };
  load: {
    avg_acwr: number | null;
    high_acwr_players: number;       // acwr > 1.5
    avg_monotony: number | null;
    high_monotony_players: number;   // monotony > 2
    spike_players: number;           // acute > chronic * 1.5
    top_load_risks: Array<{ player_id: string; player_name: string; acwr: number | null; monotony: number | null }>;
  };
  wellness: {
    red_flag_players_7d: number;
    avg_red_flag_days: number;
    top_wellness_concerns: Array<{ player_id: string; player_name: string; red_flag_days: number }>;
  };
  injuries: {
    active_players: number;
    recovering_players: number;
    by_severity: Record<string, number>;
    concentrated_positions: Array<{ position: string | null; count: number }>;
  };
  corrective: {
    players_with_active_assignments: number;
    avg_completion_pct: number;
    low_compliance_players: number;
    top_low_compliance: Array<{ player_id: string; player_name: string; completion_pct: number; active: number }>;
  };
  availability: {
    top_concerns: Array<{ player_id: string; player_name: string; category: AvailabilityCategory; score: number; primary_reason: string | null }>;
  };
  insights: SquadInsight[];   // deterministic, rule-based, derived from the fields above
};
```

Aggregations reuse the per-player maps already built inside `getSquadAvailabilityDashboard`; extract that batching into a private helper `aggregateSquadSignals()` and call it from both server fns. Insights are derived last, on the server, purely from the already-computed fields (no new queries, no new math).

## Automatic Insights (rule-based, no AI)

Pure function `buildSquadInsights(intel)` in `src/lib/intelligence.shared.ts`. Reads only fields already present on the response above; emits an insight only when the underlying count/flag is non-zero.

Rules:
- `load.high_acwr` (warning): `high_acwr_players > 0` → "N players currently have ACWR above 1.5."
- `load.spike` (warning): `spike_players > 0` → "N players show an acute training-load spike (acute > chronic × 1.5)."
- `load.monotony` (info): `high_monotony_players > 0` → "N players have training monotony above 2."
- `wellness.red_flags` (warning): `red_flag_players_7d > 0` → "N players recorded wellness red flags in the last 7 days."
- `injury.active` (critical when ≥3, else warning): `active_players > 0` → "N players currently have an active injury."
- `injury.concentration` (info): top entry of `concentrated_positions` has `count ≥ 2` AND is strictly greater than the next entry → "{Position} currently accounts for the highest injury concentration (N players)." Skip when the top position is null/Unassigned or tied.
- `corrective.low_compliance` (warning): `low_compliance_players > 0` → "N players have high corrective-compliance risk."
- `availability.unavailable` (critical): `totals.unavailable > 0` → "N players are currently unavailable."
- `availability.limited` (warning): `totals.limited > 0` → "N players are on limited availability."

Order: critical → warning → info, stable within each severity by rule declaration order. Singular/plural handled ("1 player" vs "N players").

## Query keys

`src/lib/query-keys.ts` — add `qk.intelligence.squad()` → `["intelligence", "squad"]`.

## New route

`src/routes/_authenticated/squad-intelligence.tsx` — page that calls `getSquadIntelligence` via `useServerFn` + `useQuery`. Layout:

1. **Squad Readiness** header — readiness score, availability rate, totals per category (chips linking to `/availability-dashboard`).
2. **Automatic Insights** section — compact list of `insights[]` with severity badge + message. Hidden when the array is empty. Advisory-only helper text.
3. **Load Management** card — avg ACWR, high-ACWR count, avg monotony, spike count, top 5 load risks (rows link to `/players/$id/intelligence`).
4. **Wellness Concerns** card — red-flag player count, avg red-flag days, top concerns list.
5. **Injury Concentration** card — active/recovering counts, severity breakdown, top affected positions.
6. **Corrective Compliance** card — active-assignment player count, avg completion %, low-compliance count, top low-compliance list.
7. **Availability Concerns** card — worst 8 players with category badge + primary reason.

Uses existing `RiskIndicatorBadge` and `AvailabilityCategoryBadge`. Player rows are clickable → `/players/$id/intelligence`. Advisory-only banner at top.

## Nav

`src/components/layout/app-sidebar.tsx` — add "Squad Intelligence" entry near "Squad Availability", gated by the same permissions.

## Constraints

- No schema/RLS/permission changes.
- No writes, no mutations, no automatic decisions.
- All numbers/badges/insights labeled advisory.
- Squad aggregation uses one batched pass (shared helper); no per-player `getPlayerIntelligence` calls.
- Insights are deterministic and derived only from already-computed dashboard metrics — no new queries, no new math, no AI.

## Files

Created: `src/routes/_authenticated/squad-intelligence.tsx`
Edited: `src/lib/intelligence.functions.ts`, `src/lib/intelligence.shared.ts`, `src/lib/query-keys.ts`, `src/components/layout/app-sidebar.tsx`
