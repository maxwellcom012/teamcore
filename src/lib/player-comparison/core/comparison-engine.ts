// Phase 14C — Player Comparison Engine
//
// Pure alignment + ranking pass over PlayerStatisticSets produced by the
// Player Statistics Engine. Supports both the legacy 2-player shape and the
// 2–4 player multi-comparison shape. The engine performs NO statistic
// calculation of its own; it only zips values, identifies the leader per
// row, and computes signed differences from that leader.

import type {
  ComparisonRow,
  MultiComparisonCell,
  MultiComparisonInput,
  MultiComparisonRow,
  MultiPlayerComparisonResult,
  PlayerComparisonInput,
  PlayerComparisonResult,
} from "./comparison-types";
import { diffFromLeader, isLowerBetter, pickLeaderIndex } from "./leader";

// ---------- Two-player (legacy) ----------

export function comparePlayers(input: PlayerComparisonInput): PlayerComparisonResult {
  const { a, b } = input;

  const ids = new Set<string>();
  for (const id of Object.keys(a.stats)) ids.add(id);
  for (const id of Object.keys(b.stats)) ids.add(id);
  const statisticIds = Array.from(ids).sort();

  const rows: Record<string, ComparisonRow> = {};
  for (const id of statisticIds) {
    const av = a.stats[id] ?? null;
    const bv = b.stats[id] ?? null;
    const meta = av ?? bv;
    if (!meta) continue;
    rows[id] = {
      id,
      label: meta.label,
      category: meta.category,
      unit: meta.unit,
      a: av,
      b: bv,
    };
  }

  return {
    a: { playerId: a.playerId },
    b: { playerId: b.playerId },
    statisticIds: statisticIds.filter((id) => rows[id] !== undefined),
    rows,
  };
}

// ---------- Multi-player (2–4) ----------

export function comparePlayersMulti(
  input: MultiComparisonInput,
): MultiPlayerComparisonResult {
  const { players } = input;
  if (players.length < 2 || players.length > 4) {
    throw new Error(
      `comparePlayersMulti requires 2–4 players; received ${players.length}`,
    );
  }

  // Union of statistic ids across all players, stable order = registration
  // order from the first player that surfaced each id.
  const seen = new Set<string>();
  const statisticIds: string[] = [];
  for (const p of players) {
    for (const id of Object.keys(p.stats)) {
      if (!seen.has(id)) {
        seen.add(id);
        statisticIds.push(id);
      }
    }
  }

  const rows: Record<string, MultiComparisonRow> = {};

  for (const id of statisticIds) {
    // Find metadata from the first side that produced a result for this id.
    let meta = null as null | { label: string; category: import("@/lib/player-statistics").StatisticCategory; unit?: string };
    for (const p of players) {
      const r = p.stats[id];
      if (r) {
        meta = { label: r.label, category: r.category, unit: r.unit };
        break;
      }
    }
    if (!meta) continue;

    const rawValues: (number | null)[] = players.map((p) => {
      const r = p.stats[id];
      return r ? r.raw : null;
    });
    const per90Values: (number | null)[] = players.map((p) => {
      const r = p.stats[id];
      return r && r.per90 != null ? r.per90 : null;
    });

    const lower = isLowerBetter(meta.category, id);
    const leaderIndexRaw = pickLeaderIndex(rawValues, lower);
    const leaderIndexPer90 = pickLeaderIndex(per90Values, lower);
    const leaderRawValue =
      leaderIndexRaw != null ? rawValues[leaderIndexRaw] : null;
    const leaderPer90Value =
      leaderIndexPer90 != null ? per90Values[leaderIndexPer90] : null;

    const cells: MultiComparisonCell[] = players.map((_, i) => ({
      raw: rawValues[i],
      per90: per90Values[i],
      isLeaderRaw: leaderIndexRaw === i,
      isLeaderPer90: leaderIndexPer90 === i,
      diffFromLeaderRaw: diffFromLeader(rawValues[i], leaderRawValue),
      diffFromLeaderPer90: diffFromLeader(per90Values[i], leaderPer90Value),
    }));

    rows[id] = {
      id,
      label: meta.label,
      category: meta.category,
      unit: meta.unit,
      lowerIsBetter: lower,
      cells,
      leaderIndexRaw,
      leaderIndexPer90,
    };
  }

  return {
    players: players.map((p) => ({ playerId: p.playerId })),
    statisticIds: statisticIds.filter((id) => rows[id] !== undefined),
    rows,
  };
}
