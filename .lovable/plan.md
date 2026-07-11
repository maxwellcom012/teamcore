# Phase 3A — Player Performance Intelligence (v2)

Additive read-only analytics layer. Zero schema/RLS changes. All indicators are advisory.

## What gets built

### 1. Intelligence service — `src/lib/intelligence.functions.ts`

Three authenticated server functions. Internally each shares a small set of pure helpers so the per-player and squad-wide paths compute identically.

**`getPlayerIntelligence({ playerId })`** — composes existing analytics fns for a single player:
- `availability` — `{ category, status, score, source, primary_reason, since }` (category is primary; score is secondary/advisory)
- `training_load` — `{ acute, chronic, acwr, monotony, strain, risk_level }`
- `wellness` — `{ avg7, red_flags_7d, trend }`
- `injury` — `{ active_injury, recovering_injury, injury_history_count }`
- `corrective` — `{ active_assignments, completion_pct, adherence_pct, compliance_risk }`
- `rtp` — `{ readiness_score, readiness_level }`
- `risk_indicators[]` — `{ key, label, level, detail }` for: high ACWR (>1.5), high monotony (>2), active injury, low corrective compliance (risk=high), wellness red flags (≥2 in 7d)

**`getPlayerTimeline({ playerId, limit? })`** — merged chronological events:
- injury opened/closed (from `listInjuriesForPlayer`)
- corrective assignment started/completed
- wellness red-flag days (from wellness history)
- RTP current level (single milestone snapshot — no history table exists)
- **training-load spike day** whenever `acute > chronic × 1.5` on the daily series

**`getSquadAvailabilityDashboard()`** — batched, single-pass aggregation. Returns `{ player_id, name, jersey, position, category, score, primary_reason, indicators[] }` per active player, grouped into the four categories.

### 2. Availability category (primary) + score (secondary)

Category is computed from hard signals first; score is a display-only rollup:

- **Unavailable** — current `player_availability.state ∈ {unavailable, injured, suspended}` OR active injury with severity=severe
- **Limited** — availability state = `modified_training` OR active injury (any severity) OR corrective compliance risk = high
- **Monitor** — recovering injury OR ACWR > 1.5 OR monotony > 2 OR wellness red flags ≥ 2 in 7d
- **Available** — none of the above

Score (0–100, advisory): start 100, subtract per fired condition (severe injury −60, unavailable state −60, modified_training −30, active injury −25, high corrective risk −15, ACWR spike −10, monotony spike −10, each wellness red flag −5 up to −15), clamp 0–100. UI shows score as a small caption under the category badge.

`primary_reason` = first fired condition in the order above.

### 3. Squad dashboard: batched aggregation (no N+1)

`getSquadAvailabilityDashboard()` does NOT loop `getPlayerIntelligence` per player. It runs six aggregating queries in one `Promise.all`, then folds them by `player_id` in memory:

1. `players` — id, name, jersey, primary_position, deleted_at IS NULL
2. `player_availability` — latest open row per player (`effective_to IS NULL, deleted_at IS NULL`) in one query, keyed by player_id
3. `injuries` — all rows with `status ∈ {active, recovering}` and `deleted_at IS NULL`, one query, grouped by player_id
4. `corrective_assignments` — active assignments (`status ∈ {pending, in_progress}, deleted_at IS NULL`) with `completion_pct`, grouped by player_id
5. `wellness_submissions` — last 7 days, joined to score, count red-flag days per player_id in memory
6. `srpe_submissions` — last 28 days per player_id → compute acute (7d)/chronic (28d)/monotony in memory using the same formulas as `getPlayerLoadAnalytics`

Load math is factored into a shared helper `computeLoadFromSubmissions(rows)` reused by both `getPlayerLoadAnalytics` and the batch path, so results are identical without importing per-player DB calls.

Result: **6 queries total for the whole squad**, independent of player count.

### 4. Training-load spike (timeline)

Spike event fires for a given day when `acute_load > chronic_load × 1.5`. Recorded as `{ at: date, type: "load_spike", title: "Training load spike", detail: "ACWR X.XX" }`.

### 5. Player Intelligence tab — `src/routes/_authenticated/players.$id.intelligence.tsx`

New sub-route. Adds a small tab bar (Profile ↔ Intelligence) to `players.$id.index.tsx`. Sections: Availability header (category + score caption + primary reason + risk badges) · Training Load · Wellness · Medical · Correctives · RTP · Timeline.

Reuses `LoadAnalyticsCard`, `WellnessAnalyticsCard`, `InjuryAnalyticsCard` where applicable.

### 6. Squad Availability Dashboard — `src/routes/_authenticated/availability-dashboard.tsx`

Four category columns (Available / Monitor / Limited / Unavailable). Rows show: name+jersey · position · category badge · score caption · primary reason · risk badges. Row click → `/players/$id/intelligence`. Sidebar entry added.

### 7. Query keys — `src/lib/query-keys.ts`

```
intelligence: {
  player: (playerId) => ["intelligence","player",playerId],
  timeline: (playerId) => ["intelligence","timeline",playerId],
  availabilityDashboard: () => ["intelligence","availability-dashboard"],
}
```

### 8. Shared components

- `src/components/intelligence/risk-indicator-badge.tsx`
- `src/components/intelligence/availability-category-badge.tsx`
- `src/components/intelligence/player-timeline.tsx`

## Files created

- `src/lib/intelligence.functions.ts`
- `src/lib/intelligence.shared.ts` (pure availability + load helpers; no server-only imports)
- `src/routes/_authenticated/players.$id.intelligence.tsx`
- `src/routes/_authenticated/availability-dashboard.tsx`
- `src/components/intelligence/risk-indicator-badge.tsx`
- `src/components/intelligence/availability-category-badge.tsx`
- `src/components/intelligence/player-timeline.tsx`

## Files edited

- `src/lib/query-keys.ts` — add `intelligence` group
- `src/routes/_authenticated/players.$id.index.tsx` — add tab bar
- `src/components/layout/app-sidebar.tsx` — add "Squad Availability" nav entry

## Constraints honored

- No schema migrations, no new RLS policies.
- No writes. No automatic RTP or availability changes.
- All indicators labeled advisory in UI.
- Server fns use `requireSupabaseAuth` + `requireAnyPermission` against existing view permissions.
- Squad dashboard: **6 aggregate queries total**, not per-player fan-out.
