// Phase 14F — Team Profile derivation module.
//
// Pure functions turning the Team Profile dataset + a Team Statistic Set
// into presentation-ready shapes:
//   - squad overview (age/height/weight aggregates, foot distribution)
//   - top XI + bench by minutes
//   - position appearance counts
//   - captain statistics
//   - team-identity descriptors (attacking / defensive / possession /
//     build-up styles), read STRICTLY from the existing statistic set.
//
// This module registers NO new statistics and duplicates NO engine math.

import type {
  TeamStatisticFilters,
  TeamStatisticResult,
} from "@/lib/team-statistics";
import type {
  TeamProfileDataset,
  TeamProfileParticipationRow,
  TeamProfilePlayerRow,
} from "@/lib/team-profile.functions";

// ---------- Positions ----------

export const POSITION_GROUPS = ["GK", "CB", "RB", "LB", "DM", "CM", "AM", "RW", "LW", "ST"] as const;
export type PositionKey = (typeof POSITION_GROUPS)[number];

const POSITION_ALIASES: Record<string, PositionKey> = {
  GK: "GK",
  CB: "CB",
  LCB: "CB",
  RCB: "CB",
  RB: "RB",
  RWB: "RB",
  LB: "LB",
  LWB: "LB",
  DM: "DM",
  CDM: "DM",
  CM: "CM",
  LM: "CM",
  RM: "CM",
  AM: "AM",
  CAM: "AM",
  RW: "RW",
  RF: "RW",
  LW: "LW",
  LF: "LW",
  ST: "ST",
  CF: "ST",
  FW: "ST",
};

export function normalizePosition(raw: string | null | undefined): PositionKey | null {
  if (!raw) return null;
  const key = raw.trim().toUpperCase();
  return POSITION_ALIASES[key] ?? null;
}

// ---------- Filter helpers ----------

function matchPassesFilter(
  m: { season_id: string | null; competition_type: string; venue_type: string; kickoff_at: string; abandoned: boolean | null },
  f: TeamStatisticFilters,
): boolean {
  if (m.abandoned) return false;
  if (f.season_id) {
    const s = f.season_id;
    if (Array.isArray(s)) {
      if (!m.season_id || !s.includes(m.season_id)) return false;
    } else if (m.season_id !== s) return false;
  }
  const c = m.competition_type;
  if (f.official_only && (c === "friendly" || c === "training_match")) return false;
  if (f.league_only && c !== "league") return false;
  if (f.cup_only && c !== "cup") return false;
  if (f.friendly_only && c !== "friendly") return false;
  if (f.competition_type) {
    const ct = f.competition_type;
    if (Array.isArray(ct)) {
      if (!ct.includes(c)) return false;
    } else if (ct !== c) return false;
  }
  const v = m.venue_type;
  if (f.home_only && v !== "home") return false;
  if (f.away_only && v !== "away") return false;
  if (f.venue_type) {
    const vt = f.venue_type;
    if (Array.isArray(vt)) {
      if (!(vt as string[]).includes(v)) return false;
    } else if (vt !== v) return false;
  }
  if (f.date_from && m.kickoff_at < f.date_from) return false;
  if (f.date_to && m.kickoff_at.slice(0, 10) > f.date_to) return false;
  return true;
}

// ---------- Squad overview ----------

export interface SquadOverview {
  squadSize: number;
  avgAgeYears: number | null;
  avgHeightCm: number | null;
  avgWeightKg: number | null;
  footDistribution: { left: number; right: number; both: number; unknown: number };
}

function yearsBetween(fromIso: string, ref = new Date()): number {
  const dob = new Date(fromIso);
  if (Number.isNaN(dob.getTime())) return 0;
  const diff = ref.getTime() - dob.getTime();
  return diff / (365.25 * 24 * 60 * 60 * 1000);
}

export function deriveSquadOverview(players: TeamProfilePlayerRow[]): SquadOverview {
  const ages: number[] = [];
  const heights: number[] = [];
  const weights: number[] = [];
  const dist = { left: 0, right: 0, both: 0, unknown: 0 };

  for (const p of players) {
    if (p.date_of_birth) ages.push(yearsBetween(p.date_of_birth));
    if (typeof p.height_cm === "number") heights.push(p.height_cm);
    if (typeof p.weight_kg === "number") weights.push(p.weight_kg);
    if (p.preferred_foot === "left") dist.left++;
    else if (p.preferred_foot === "right") dist.right++;
    else if (p.preferred_foot === "both") dist.both++;
    else dist.unknown++;
  }

  const avg = (a: number[]) =>
    a.length === 0 ? null : Math.round((a.reduce((s, v) => s + v, 0) / a.length) * 10) / 10;

  return {
    squadSize: players.length,
    avgAgeYears: avg(ages),
    avgHeightCm: avg(heights),
    avgWeightKg: avg(weights),
    footDistribution: dist,
  };
}

// ---------- Roster derivation (uses filtered participations) ----------

export interface PlayerMinutesRow {
  playerId: string;
  displayName: string;
  jerseyNumber: number | null;
  primaryPosition: PositionKey | null;
  matches: number;
  minutes: number;
}

export interface CaptainSummary {
  playerId: string | null;
  displayName: string | null;
  appearances: number;
  minutes: number;
}

export interface PositionAppearance {
  position: PositionKey;
  appearances: number;
  minutes: number;
}

export interface RosterDerivation {
  topXI: PlayerMinutesRow[];
  bench: PlayerMinutesRow[];
  positionAppearances: PositionAppearance[];
  captain: CaptainSummary;
  formation: string | null;
}

function playerDisplayName(p: TeamProfilePlayerRow): string {
  return (
    p.display_name?.trim() ||
    p.full_name?.trim() ||
    [p.first_name, p.last_name].filter(Boolean).join(" ").trim() ||
    "Unknown"
  );
}

export function deriveRoster(
  dataset: TeamProfileDataset,
  filters: TeamStatisticFilters,
): RosterDerivation {
  const matchIds = new Set(dataset.matches.filter((m) => matchPassesFilter(m, filters)).map((m) => m.id));
  const parts = dataset.participations.filter((p) => matchIds.has(p.match_id));
  const playerById = new Map(dataset.players.map((p) => [p.id, p]));

  // Minutes + appearances per player.
  const byPlayer = new Map<string, PlayerMinutesRow>();
  for (const p of parts) {
    const player = playerById.get(p.player_id);
    if (!player) continue;
    const cur = byPlayer.get(p.player_id) ?? {
      playerId: p.player_id,
      displayName: playerDisplayName(player),
      jerseyNumber: player.jersey_number,
      primaryPosition: normalizePosition(player.primary_position),
      matches: 0,
      minutes: 0,
    };
    cur.matches += 1;
    cur.minutes += p.minutes_played ?? 0;
    byPlayer.set(p.player_id, cur);
  }

  const ranked = Array.from(byPlayer.values()).sort((a, b) => b.minutes - a.minutes);
  const topXI = ranked.slice(0, 11);
  const bench = ranked.slice(11);

  // Position appearances — from participation rows (played-in position),
  // fall back to player.primary_position when the row didn't record one.
  const posAcc = new Map<PositionKey, { appearances: number; minutes: number }>();
  for (const p of parts) {
    const key =
      normalizePosition(p.position) ??
      normalizePosition(playerById.get(p.player_id)?.primary_position ?? null);
    if (!key) continue;
    const cur = posAcc.get(key) ?? { appearances: 0, minutes: 0 };
    cur.appearances += 1;
    cur.minutes += p.minutes_played ?? 0;
    posAcc.set(key, cur);
  }
  const positionAppearances: PositionAppearance[] = POSITION_GROUPS.map((key) => ({
    position: key,
    appearances: posAcc.get(key)?.appearances ?? 0,
    minutes: posAcc.get(key)?.minutes ?? 0,
  }));

  // Captain.
  const capAcc = new Map<string, { appearances: number; minutes: number }>();
  for (const p of parts) {
    if (!p.is_captain) continue;
    const cur = capAcc.get(p.player_id) ?? { appearances: 0, minutes: 0 };
    cur.appearances += 1;
    cur.minutes += p.minutes_played ?? 0;
    capAcc.set(p.player_id, cur);
  }
  let captain: CaptainSummary = { playerId: null, displayName: null, appearances: 0, minutes: 0 };
  for (const [pid, agg] of capAcc.entries()) {
    if (agg.appearances > captain.appearances) {
      const pl = playerById.get(pid);
      captain = {
        playerId: pid,
        displayName: pl ? playerDisplayName(pl) : "Unknown",
        appearances: agg.appearances,
        minutes: agg.minutes,
      };
    }
  }

  const formation = deriveFormation(positionAppearances);

  return { topXI, bench, positionAppearances, captain, formation };
}

// Best-effort formation guess from the four line counts.
function deriveFormation(rows: PositionAppearance[]): string | null {
  const totals = rows.reduce<Record<string, number>>((acc, r) => {
    acc[r.position] = r.appearances;
    return acc;
  }, {});
  const def = (totals.CB ?? 0) + (totals.RB ?? 0) + (totals.LB ?? 0);
  const mid = (totals.DM ?? 0) + (totals.CM ?? 0) + (totals.AM ?? 0);
  const att = (totals.RW ?? 0) + (totals.LW ?? 0) + (totals.ST ?? 0);
  const outfield = def + mid + att;
  if (outfield === 0) return null;
  const scale = 10 / outfield;
  const d = Math.max(3, Math.min(5, Math.round(def * scale)));
  const a = Math.max(1, Math.min(3, Math.round(att * scale)));
  const m = Math.max(2, 10 - d - a);
  return `${d}-${m}-${a}`;
}

// ---------- Team Identity ----------
//
// Reads ONLY from the existing TeamStatisticResult set produced by the
// Team Statistics Engine. No new math beyond ratios of already-computed
// counters — this is a display projection, not a new statistic.

export interface TeamIdentity {
  attackingStyle: string;
  defensiveStyle: string;
  possessionStyle: string;
  buildUpStyle: string;
}

function statOf(
  stats: Record<string, TeamStatisticResult> | TeamStatisticResult[],
  id: string,
): TeamStatisticResult | undefined {
  if (Array.isArray(stats)) return stats.find((s) => s.id === id);
  return stats[id];
}

export function deriveTeamIdentity(
  stats: Record<string, TeamStatisticResult> | TeamStatisticResult[],
): TeamIdentity {
  const matches = statOf(stats, "matches")?.raw ?? 0;
  const goalsFor = statOf(stats, "goals_for")?.raw ?? 0;
  const goalsAgainst = statOf(stats, "goals_against")?.raw ?? 0;
  const shots = statOf(stats, "shots")?.raw ?? 0;
  const shotsOnTarget = statOf(stats, "shots_on_target")?.raw ?? 0;
  const totalPasses = statOf(stats, "total_passes")?.raw ?? 0;
  const successfulPasses = statOf(stats, "successful_passes")?.raw ?? 0;
  const cleanSheets = statOf(stats, "clean_sheets")?.raw ?? 0;

  if (matches === 0) {
    return {
      attackingStyle: "Insufficient data",
      defensiveStyle: "Insufficient data",
      possessionStyle: "Insufficient data",
      buildUpStyle: "Insufficient data",
    };
  }

  const gfPer = goalsFor / matches;
  const gaPer = goalsAgainst / matches;
  const shotsPer = shots / matches;
  const csRate = cleanSheets / matches;
  const passesPer = totalPasses / matches;

  // Accuracy comes from the engine's canonical statistics, whose denominators
  // only include actions with a verified result. Recomputing them from the raw
  // counters here divided by every attempt, which understated both rates.
  const shotAccuracyStat = statOf(stats, "shot_accuracy")?.raw;
  const passAccuracyStat = statOf(stats, "pass_accuracy")?.raw;
  const shotAccuracy =
    typeof shotAccuracyStat === "number" && shots > 0
      ? shotAccuracyStat / 100
      : shots === 0
        ? null
        : shotsOnTarget / shots;
  const passAccuracy =
    typeof passAccuracyStat === "number" && totalPasses > 0
      ? passAccuracyStat / 100
      : totalPasses === 0
        ? null
        : successfulPasses / totalPasses;

  const attacking =
    gfPer >= 2 && shotsPer >= 12
      ? "High-volume attacking"
      : gfPer >= 1.5
        ? "Balanced attacking"
        : shotAccuracy !== null && shotAccuracy >= 0.4
          ? "Efficient, low-volume"
          : shots === 0
            ? "Insufficient data"
            : "Conservative attacking";

  const defensive =
    csRate >= 0.4
      ? "Solid defensive block"
      : gaPer <= 1
        ? "Compact defensive"
        : gaPer <= 1.5
          ? "Balanced defensive"
          : "Open defensive";

  const possession =
    totalPasses === 0
      ? "Insufficient data"
      : passesPer >= 400
      ? "High possession"
      : passesPer >= 250
        ? "Balanced possession"
        : "Direct, low possession";

  const buildUp =
    passAccuracy === null
      ? "Insufficient data"
      : passAccuracy >= 0.85
        ? "Patient short build-up"
        : passAccuracy >= 0.75
          ? "Progressive build-up"
          : "Direct long build-up";

  return {
    attackingStyle: attacking,
    defensiveStyle: defensive,
    possessionStyle: possession,
    buildUpStyle: buildUp,
  };
}

// ---------- Competition breakdown ----------

export interface CompetitionBreakdownRow {
  competition_type: string;
  matches: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
}

// Uses ONLY the (already-filtered) match rows the engine consumed;
// counts are trivial groupings, not new statistics.
export function deriveCompetitionBreakdown(
  matches: {
    competition_type: string;
    score_own: number | null;
    score_opponent: number | null;
    status?: string | null;
    abandoned?: boolean | null;
  }[],
): CompetitionBreakdownRow[] {
  const acc = new Map<string, CompetitionBreakdownRow>();
  for (const m of matches) {
    if (m.abandoned) continue;
    const so = m.score_own;
    const sp = m.score_opponent;
    if (so === null || sp === null) continue;
    const key = m.competition_type ?? "unknown";
    const row =
      acc.get(key) ??
      {
        competition_type: key,
        matches: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        goalsFor: 0,
        goalsAgainst: 0,
      };
    row.matches += 1;
    row.goalsFor += so;
    row.goalsAgainst += sp;
    if (so > sp) row.wins += 1;
    else if (so < sp) row.losses += 1;
    else row.draws += 1;
    acc.set(key, row);
  }
  return Array.from(acc.values()).sort((a, b) => b.matches - a.matches);
}
