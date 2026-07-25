// Phase 14G — Team Comparison Engine
//
// Pure alignment pass over TeamStatisticSets. Zips values across 2–4 teams
// by statistic id, identifies the leader per row (raw and per-match), and
// records signed differences from that leader. No math beyond subtraction
// from the engine-provided leader value.

import type {
  TeamComparisonCell,
  TeamComparisonInput,
  TeamComparisonResult,
  TeamComparisonRow,
} from "./comparison-types";
import {
  diffFromTeamLeader,
  isLowerBetterTeamMetric,
  pickTeamLeaderIndex,
} from "./leader";

export function compareTeamsMulti(
  input: TeamComparisonInput,
): TeamComparisonResult {
  const { teams } = input;
  if (teams.length < 2 || teams.length > 4) {
    throw new Error(
      `compareTeamsMulti requires 2–4 teams; received ${teams.length}`,
    );
  }

  const seen = new Set<string>();
  const statisticIds: string[] = [];
  for (const t of teams) {
    for (const id of Object.keys(t.stats)) {
      if (!seen.has(id)) {
        seen.add(id);
        statisticIds.push(id);
      }
    }
  }

  const rows: Record<string, TeamComparisonRow> = {};

  for (const id of statisticIds) {
    let meta:
      | null
      | {
          label: string;
          category: import("@/lib/team-statistics").TeamStatisticCategory;
          unit?: string;
        } = null;
    for (const t of teams) {
      const r = t.stats[id];
      if (r) {
        meta = { label: r.label, category: r.category, unit: r.unit };
        break;
      }
    }
    if (!meta) continue;

    const rawValues: (number | null)[] = teams.map((t) => {
      const r = t.stats[id];
      return r ? r.raw : null;
    });
    const perMatchValues: (number | null)[] = teams.map((t) => {
      const r = t.stats[id];
      return r && r.perMatch != null ? r.perMatch : null;
    });

    const lower = isLowerBetterTeamMetric(meta.category, id);
    const leaderIndexRaw = pickTeamLeaderIndex(rawValues, lower);
    const leaderIndexPerMatch = pickTeamLeaderIndex(perMatchValues, lower);
    const leaderRawValue =
      leaderIndexRaw != null ? rawValues[leaderIndexRaw] : null;
    const leaderPerMatchValue =
      leaderIndexPerMatch != null ? perMatchValues[leaderIndexPerMatch] : null;

    const cells: TeamComparisonCell[] = teams.map((_, i) => ({
      raw: rawValues[i],
      perMatch: perMatchValues[i],
      isLeaderRaw: leaderIndexRaw === i,
      isLeaderPerMatch: leaderIndexPerMatch === i,
      diffFromLeaderRaw: diffFromTeamLeader(rawValues[i], leaderRawValue),
      diffFromLeaderPerMatch: diffFromTeamLeader(
        perMatchValues[i],
        leaderPerMatchValue,
      ),
    }));

    rows[id] = {
      id,
      label: meta.label,
      category: meta.category,
      unit: meta.unit,
      lowerIsBetter: lower,
      cells,
      leaderIndexRaw,
      leaderIndexPerMatch,
    };
  }

  return {
    teams: teams.map((t) => ({ teamId: t.teamId, label: t.label })),
    statisticIds: statisticIds.filter((id) => rows[id] !== undefined),
    rows,
  };
}
