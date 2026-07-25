// Pure helpers used by the multi-player comparison engine to identify the
// leading value in a row and compute signed differences. No React, no I/O.

import type { StatisticCategory } from "@/lib/player-statistics";

/**
 * Direction rule per statistic. Discipline stats and own goals are lower-is-
 * better; everything else is higher-is-better. This is the single source of
 * truth for leader highlighting.
 */
export function isLowerBetter(category: StatisticCategory, id: string): boolean {
  if (category === "discipline") return true;
  if (id === "own_goals") return true;
  return false;
}

/**
 * Returns the index of the strictly-best value in `values`. Missing values
 * (`null`) are ignored. On ties at the extreme, returns null (no leader
 * highlight) to avoid picking an arbitrary winner.
 */
export function pickLeaderIndex(
  values: (number | null)[],
  lowerIsBetter: boolean,
): number | null {
  let bestIdx = -1;
  let bestVal = lowerIsBetter ? Infinity : -Infinity;
  let tied = false;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v == null || !Number.isFinite(v)) continue;
    if (lowerIsBetter ? v < bestVal : v > bestVal) {
      bestVal = v;
      bestIdx = i;
      tied = false;
    } else if (v === bestVal) {
      tied = true;
    }
  }
  if (bestIdx < 0) return null;
  if (tied) return null;
  return bestIdx;
}

/**
 * Signed delta from the leader. For higher-is-better metrics, non-leaders
 * are ≤ 0. For lower-is-better metrics, non-leaders are ≥ 0. The leader row
 * always has 0. Returns null when the value is missing.
 */
export function diffFromLeader(
  value: number | null,
  leaderValue: number | null,
): number | null {
  if (value == null || !Number.isFinite(value)) return null;
  if (leaderValue == null || !Number.isFinite(leaderValue)) return null;
  return value - leaderValue;
}
