import type {
  DefensiveTransitionOutcome,
  DefensiveTransitionRow,
} from "@/lib/team-transitions";
import type { PitchThird } from "@/lib/pitch-orientation";

export interface DefensiveLossPoint {
  sequenceId: string;
  matchId: string | null;
  playerId: string | null;
  x: number;
  y: number;
  reasonKey: string;
  reasonLabel: string;
  outcome: DefensiveTransitionOutcome;
}

export interface DefensiveLossPlayerRow {
  playerId: string;
  losses: number;
  defensiveThird: number;
  middleThird: number;
  finalThird: number;
  leadingReason: string;
}

export interface DefensiveLossTrendRow {
  matchId: string;
  losses: number;
  defensiveThirdLosses: number;
  recovered: number;
  recoveryRate: number | null;
}

export interface DefensiveLossAnalysis {
  total: number;
  located: number;
  withoutLocation: number;
  defensiveThird: number;
  points: DefensiveLossPoint[];
  byReason: { key: string; label: string; count: number }[];
  byOutcome: { key: DefensiveTransitionOutcome; label: string; count: number }[];
  players: DefensiveLossPlayerRow[];
  trends: DefensiveLossTrendRow[];
}

const OUTCOME_LABEL: Record<DefensiveTransitionOutcome, string> = {
  ball_recovered: "Ball recovered",
  goal_conceded: "Goal conceded",
  defensive_action_only: "Defensive action only",
  not_tagged: "Nothing tagged after",
};

const REASON_LABEL: Record<string, string> = {
  turnover_lost: "Turnover tagged",
  offside: "Offside",
  foul_committed: "Foul committed",
  corner_conceded: "Corner conceded",
};

const human = (value: string) =>
  value.replace(/_/g, " ").replace(/^./, (letter) => letter.toUpperCase());

function reasonOf(row: DefensiveTransitionRow) {
  if (row.lossReason === "unsuccessful_action") {
    const action = row.lossAction ? human(row.lossAction) : "Action";
    return { key: `unsuccessful:${row.lossAction ?? "unknown"}`, label: `${action} unsuccessful` };
  }
  return {
    key: row.lossReason,
    label: REASON_LABEL[row.lossReason] ?? human(row.lossReason),
  };
}

const bump = (map: Map<string, number>, key: string) =>
  map.set(key, (map.get(key) ?? 0) + 1);

export function analyseDefensivePossessionLoss(
  rows: readonly DefensiveTransitionRow[],
): DefensiveLossAnalysis {
  const reasons = new Map<string, { label: string; count: number }>();
  const outcomes = new Map<DefensiveTransitionOutcome, number>();
  const players = new Map<
    string,
    { losses: number; thirds: Record<PitchThird, number>; reasons: Map<string, number> }
  >();
  const trends = new Map<string, { losses: number; defensiveThirdLosses: number; recovered: number }>();
  const points: DefensiveLossPoint[] = [];

  for (const row of rows) {
    const reason = reasonOf(row);
    const reasonRow = reasons.get(reason.key) ?? { label: reason.label, count: 0 };
    reasonRow.count += 1;
    reasons.set(reason.key, reasonRow);
    outcomes.set(row.outcome, (outcomes.get(row.outcome) ?? 0) + 1);

    if (row.loss) {
      points.push({
        sequenceId: row.sequenceId,
        matchId: row.matchId,
        playerId: row.lossPlayerId,
        x: row.loss.x,
        y: row.loss.y,
        reasonKey: reason.key,
        reasonLabel: reason.label,
        outcome: row.outcome,
      });
    }

    if (row.lossPlayerId) {
      const player = players.get(row.lossPlayerId) ?? {
        losses: 0,
        thirds: { defensive: 0, middle: 0, attacking: 0 },
        reasons: new Map<string, number>(),
      };
      player.losses += 1;
      if (row.lossThird) player.thirds[row.lossThird] += 1;
      bump(player.reasons, reason.label);
      players.set(row.lossPlayerId, player);
    }

    if (row.matchId) {
      const trend = trends.get(row.matchId) ?? {
        losses: 0,
        defensiveThirdLosses: 0,
        recovered: 0,
      };
      trend.losses += 1;
      if (row.lossThird === "defensive") trend.defensiveThirdLosses += 1;
      if (row.recovered) trend.recovered += 1;
      trends.set(row.matchId, trend);
    }
  }

  return {
    total: rows.length,
    located: points.length,
    withoutLocation: rows.length - points.length,
    defensiveThird: rows.filter((row) => row.lossThird === "defensive").length,
    points,
    byReason: [...reasons.entries()]
      .map(([key, value]) => ({ key, ...value }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
    byOutcome: (Object.keys(OUTCOME_LABEL) as DefensiveTransitionOutcome[]).map((key) => ({
      key,
      label: OUTCOME_LABEL[key],
      count: outcomes.get(key) ?? 0,
    })),
    players: [...players.entries()]
      .map(([playerId, player]) => ({
        playerId,
        losses: player.losses,
        defensiveThird: player.thirds.defensive,
        middleThird: player.thirds.middle,
        finalThird: player.thirds.attacking,
        leadingReason:
          [...player.reasons.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ??
          "Not tagged",
      }))
      .sort((a, b) => b.losses - a.losses || b.defensiveThird - a.defensiveThird),
    trends: [...trends.entries()].map(([matchId, trend]) => ({
      matchId,
      ...trend,
      recoveryRate: trend.losses > 0 ? (trend.recovered / trend.losses) * 100 : null,
    })),
  };
}