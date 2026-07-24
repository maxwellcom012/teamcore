// Shared build-up predicates. A build-up possession is defined as one that
// starts in our defensive third — i.e. the team constructs play from the back.
// Reused by every build_up_* metric (>2 metrics), so it lives here per the
// helpers rule from the Phase 6D.2 brief.

import type { PossessionContext } from "@/lib/football-context";
import type { AnalyticsContext } from "../core/analytics-context";

export function isBuildUpPossession(poss: PossessionContext): boolean {
  return poss.startThird === "defensive";
}

export function isSuccessfulBuildUp(poss: PossessionContext): boolean {
  // Reaching the final third is the canonical build-up success criterion.
  return isBuildUpPossession(poss) && poss.reachedFinalThird;
}

export function isFailedBuildUp(poss: PossessionContext): boolean {
  return isBuildUpPossession(poss) && !poss.reachedFinalThird;
}

// Direct build-up: reached final third in few passes. Patient: many passes.
export const DIRECT_BUILDUP_MAX_PASSES = 4;
export const PATIENT_BUILDUP_MIN_PASSES = 8;

export function getBuildUps(ctx: AnalyticsContext): PossessionContext[] {
  return ctx.possessions.filter(isBuildUpPossession);
}
