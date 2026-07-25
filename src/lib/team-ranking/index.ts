// Team Ranking — Phase 14J
//
// Pure projection layer over the Team Statistics Engine. Given a set of
// teams and their pre-computed TeamStatisticSets, produces sorted ranking
// rows for a chosen statistic. No calculations, no engine, no I/O.

import type { TeamStatisticSet } from "@/lib/team-statistics";

export interface TeamRankingEntry {
  teamId: string;
  label: string;
  clubName: string;
  seasonId: string | null;
  seasonName: string | null;
  stats: TeamStatisticSet;
}

export type TeamRankingSort =
  | "raw-hi"
  | "raw-lo"
  | "per-match-hi"
  | "per-match-lo"
  | "label-asc"
  | "label-desc";

export interface TeamRankingRow {
  teamId: string;
  label: string;
  clubName: string;
  seasonId: string | null;
  seasonName: string | null;
  /** All engine results for this team keyed by statistic id. */
  stats: TeamStatisticSet;
  /** 1-based rank on the chosen statistic; null if value is missing. */
  rank: number | null;
}

function safeNum(n: number | null | undefined): number {
  return n == null || !Number.isFinite(n) ? Number.NEGATIVE_INFINITY : n;
}

export interface RankTeamsInput {
  teams: TeamRankingEntry[];
  statisticId: string;
  sort: TeamRankingSort;
}

/**
 * Ranks teams on `statisticId` using either raw or per-match values.
 * Rank is tie-aware (dense-ish: equal values share the same rank; the
 * next distinct value's rank is (index + 1)). Alphabetical modes do not
 * assign ranks.
 */
export function rankTeams(input: RankTeamsInput): TeamRankingRow[] {
  const { teams, statisticId, sort } = input;

  const rows: TeamRankingRow[] = teams.map((t) => ({
    teamId: t.teamId,
    label: t.label,
    clubName: t.clubName,
    seasonId: t.seasonId,
    seasonName: t.seasonName,
    stats: t.stats,
    rank: null,
  }));

  const pickValue = (r: TeamRankingRow): number | null => {
    const res = r.stats[statisticId];
    if (!res) return null;
    if (sort === "raw-hi" || sort === "raw-lo") return res.raw;
    if (sort === "per-match-hi" || sort === "per-match-lo") return res.perMatch;
    return res.raw;
  };

  if (sort === "label-asc" || sort === "label-desc") {
    rows.sort((a, b) => a.label.localeCompare(b.label));
    if (sort === "label-desc") rows.reverse();
    return rows;
  }

  const desc = sort === "raw-hi" || sort === "per-match-hi";
  rows.sort((a, b) => {
    const av = safeNum(pickValue(a));
    const bv = safeNum(pickValue(b));
    return desc ? bv - av : av - bv;
  });

  // Assign ranks (ties share a rank).
  let lastVal: number | null = null;
  let lastRank = 0;
  rows.forEach((row, i) => {
    const v = pickValue(row);
    if (v == null || !Number.isFinite(v)) {
      row.rank = null;
      return;
    }
    if (lastVal === null || v !== lastVal) {
      lastRank = i + 1;
      lastVal = v;
    }
    row.rank = lastRank;
  });

  return rows;
}
