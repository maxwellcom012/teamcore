// Pure helpers used by the team comparison projection to identify the
// leading value in a row and compute signed differences. No I/O, no React.

import type { TeamStatisticCategory } from "@/lib/team-statistics";

/** Discipline stats (yellow / red cards, fouls) are lower-is-better. */
export function isLowerBetterTeamMetric(
  category: TeamStatisticCategory,
  id: string,
): boolean {
  if (category === "discipline") return true;
  if (id === "goals_against") return true;
  if (id === "losses") return true;
  return false;
}

/** Returns the strictly-best index, or null on ties / all-missing. */
export function pickTeamLeaderIndex(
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

/** Signed delta from the leader. Leader is 0; missing → null. */
export function diffFromTeamLeader(
  value: number | null,
  leaderValue: number | null,
): number | null {
  if (value == null || !Number.isFinite(value)) return null;
  if (leaderValue == null || !Number.isFinite(leaderValue)) return null;
  return value - leaderValue;
}
