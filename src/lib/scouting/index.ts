// Phase 14I — Scouting: pure projection, filter, and sort layer.
//
// Scouting is a pure projection over the Player Statistics Engine. It does
// not compute any statistic itself: it receives a SquadStatisticSet (already
// produced by the engine under the active statistics filters) plus a
// directory of extended player metadata (nationality, preferred foot, age,
// etc.) and produces rows the UI can filter/sort/render.
//
// Contracts:
//   - Engine builds once per dataset (owned by the container).
//   - Statistics recompute only when StatisticFilters change.
//   - Search, non-statistic filters, sorting, and column visibility never
//     re-run the engine — they operate on the projected rows.

import type {
  PlayerStatisticSet,
  SquadStatisticSet,
  StatisticResult,
} from "@/lib/player-statistics";
import type { ScoutingPlayerDirectoryEntry } from "@/lib/scouting.functions";
import { positionGroup, type PositionGroup } from "@/lib/player-comparison";

// ---------- Row shape ----------

export interface ScoutingRow {
  player_id: string;
  display_name: string;
  primary_position: string | null;
  position_group: PositionGroup;
  nationality: string | null;
  preferred_foot: string | null;
  age: number | null; // years, integer
  season_id: string | null;
  season_name: string | null;
  jersey_number: number | null;
  photo_path: string | null;
  /** The engine's per-statistic result set, keyed by statistic id. */
  stats: PlayerStatisticSet;
}

// ---------- Non-statistic filters ----------

export interface ScoutingUiFilters {
  search: string;
  positionGroup: PositionGroup | "all";
  nationality: string | "all";
  preferredFoot: string | "all";
  seasonId: string | "all";
  ageMin: number | null;
  ageMax: number | null;
}

export const DEFAULT_SCOUTING_UI_FILTERS: ScoutingUiFilters = {
  search: "",
  positionGroup: "all",
  nationality: "all",
  preferredFoot: "all",
  seasonId: "all",
  ageMin: null,
  ageMax: null,
};

// ---------- Sort ----------

export type ScoutingSortMode = "raw_desc" | "raw_asc" | "per90_desc" | "per90_asc";

export interface ScoutingSort {
  /** Column id — either "player", "position", or a statistic id. */
  columnId: string;
  mode: ScoutingSortMode;
}

// ---------- Age ----------

function computeAge(dob: string | null): number | null {
  if (!dob) return null;
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age--;
  return age;
}

// ---------- Projection ----------

/**
 * Build scouting rows by joining the engine's SquadStatisticSet with the
 * directory. Every player in the directory produces one row — even those
 * without statistics, so scouts can still filter/find them.
 */
export function projectScoutingRows(
  directory: ScoutingPlayerDirectoryEntry[],
  squadStats: SquadStatisticSet,
): ScoutingRow[] {
  const rows: ScoutingRow[] = [];
  for (const p of directory) {
    rows.push({
      player_id: p.id,
      display_name: p.display_name,
      primary_position: p.primary_position,
      position_group: positionGroup(p.primary_position),
      nationality: p.nationality,
      preferred_foot: p.preferred_foot,
      age: computeAge(p.date_of_birth),
      season_id: p.season_id,
      season_name: p.season_name,
      jersey_number: p.jersey_number,
      photo_path: p.photo_path,
      stats: squadStats[p.id] ?? {},
    });
  }
  return rows;
}

// ---------- Filtering ----------

function matchesSearch(row: ScoutingRow, needle: string): boolean {
  if (!needle) return true;
  const q = needle.trim().toLowerCase();
  if (!q) return true;
  const fields = [
    row.display_name,
    row.primary_position,
    row.nationality,
    row.season_name,
  ];
  return fields.some((f) => f && f.toLowerCase().includes(q));
}

export function filterScoutingRows(
  rows: ScoutingRow[],
  filters: ScoutingUiFilters,
): ScoutingRow[] {
  return rows.filter((r) => {
    if (!matchesSearch(r, filters.search)) return false;
    if (filters.positionGroup !== "all" && r.position_group !== filters.positionGroup)
      return false;
    if (filters.nationality !== "all" && r.nationality !== filters.nationality)
      return false;
    if (filters.preferredFoot !== "all" && r.preferred_foot !== filters.preferredFoot)
      return false;
    if (filters.seasonId !== "all" && r.season_id !== filters.seasonId) return false;
    if (filters.ageMin != null && (r.age == null || r.age < filters.ageMin)) return false;
    if (filters.ageMax != null && (r.age == null || r.age > filters.ageMax)) return false;
    return true;
  });
}

// ---------- Sorting ----------

function nullSafeCompare(
  a: number | string | null | undefined,
  b: number | string | null | undefined,
  dir: "asc" | "desc",
): number {
  if (a == null && b == null) return 0;
  if (a == null) return 1; // nulls always last
  if (b == null) return -1;
  let cmp: number;
  if (typeof a === "number" && typeof b === "number") cmp = a - b;
  else cmp = String(a).localeCompare(String(b));
  return dir === "asc" ? cmp : -cmp;
}

export function sortScoutingRows(
  rows: ScoutingRow[],
  sort: ScoutingSort,
): ScoutingRow[] {
  const copy = [...rows];
  const { columnId, mode } = sort;
  if (columnId === "player") {
    copy.sort((a, b) =>
      nullSafeCompare(a.display_name, b.display_name, mode.endsWith("asc") ? "asc" : "desc"),
    );
    return copy;
  }
  if (columnId === "position") {
    copy.sort((a, b) =>
      nullSafeCompare(a.primary_position, b.primary_position, mode.endsWith("asc") ? "asc" : "desc"),
    );
    return copy;
  }
  const readValue = (r: ScoutingRow): number | null => {
    const s: StatisticResult | undefined = r.stats[columnId];
    if (!s) return null;
    return mode.startsWith("raw") ? s.raw : s.per90;
  };
  const dir: "asc" | "desc" = mode.endsWith("asc") ? "asc" : "desc";
  copy.sort((a, b) => nullSafeCompare(readValue(a), readValue(b), dir));
  return copy;
}

// ---------- Column resolution ----------

export interface ScoutingStatisticColumn {
  id: string;
  label: string;
  category: string;
  unit?: string;
}

/** All statistic ids that any row emitted, in first-seen order. */
export function collectStatisticColumns(rows: ScoutingRow[]): ScoutingStatisticColumn[] {
  const seen = new Set<string>();
  const out: ScoutingStatisticColumn[] = [];
  for (const r of rows) {
    for (const [id, res] of Object.entries(r.stats)) {
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({ id, label: res.label, category: res.category, unit: res.unit });
    }
  }
  return out;
}

// ---------- Facet extraction (used by dropdowns) ----------

export function collectNationalities(rows: ScoutingRow[]): string[] {
  const s = new Set<string>();
  for (const r of rows) if (r.nationality) s.add(r.nationality);
  return [...s].sort();
}

export function collectPreferredFeet(rows: ScoutingRow[]): string[] {
  const s = new Set<string>();
  for (const r of rows) if (r.preferred_foot) s.add(r.preferred_foot);
  return [...s].sort();
}
