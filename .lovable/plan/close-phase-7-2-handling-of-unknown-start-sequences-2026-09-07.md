# Close Phase 7.2 — Handling of Unknown-Start Sequences

## Decision

Sequences with `start_reason = unknown` (≈515 of 1,562) are **not merged** into Team Profile headline totals. They form a separate, visible category: **partial possessions**.

## Rationale

- A sequence with an unknown start cannot be reliably typed (build-up vs regain vs restart), so including it in type-based comparisons would pollute them.
- Dropping it entirely would understate reality — these sequences contain real tagged events (progression, shots, goals).
- As tagging quality improves in future matches, the partial share shrinks automatically with no code change.

## Implementation (small, additive — no changes to existing behavior)

1. **Engine contract** (`src/lib/sequences/`):
   - Add a derived flag on each `MatchSequence`: `startKnown: boolean` (true unless `start_reason === 'unknown'`).
   - In `summarizeSequences`, split every aggregate into three buckets: `complete` (start known), `partial` (start unknown), `total` (sum, labeled clearly). No metric is averaged across buckets in a way that hides the split.
2. **Types/docs**: document the rule in `sequence-types.ts` comments so future consumers (Team Profile, Player Profile, Playlists) inherit the same convention instead of re-deciding it.
3. **Tests**: extend `sequence-engine.test.ts` with cases asserting the three-bucket summary split and that partial sequences never influence classification-type distributions.

## Explicitly out of scope

- No UI changes, no Team Profile build yet, no changes to historical data, taxonomy, or the tagging workspace.
- No re-classification of unknown-start sequences (they stay honestly "unknown").

## Verification

- Full Vitest suite, `bunx tsgo --noEmit`, and production build must stay green.
