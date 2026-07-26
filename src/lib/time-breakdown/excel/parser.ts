// Client-side Excel parser for a single half's Time Breakdown file.
// Expected sheets:
//   - "Total": header row [Category, Action, Total, Good, Bad]
//   - "Team":  header row [Action, Number of actions, Time, Time, ...]
// Both sheets are matched case-insensitively; if not found we fall back to
// the first / second sheet by index.

import * as XLSX from "xlsx";
import { matchAction } from "../core/action-catalog";
import type { ActionRow, Half, ParseResult } from "../core/types";
import { parseTimestampToSeconds } from "./time";

type Cell = string | number | boolean | Date | null | undefined;
type Row = Cell[];

function findSheet(wb: XLSX.WorkBook, name: string, fallbackIndex: number): XLSX.WorkSheet | null {
  const target = name.toLowerCase();
  const hit = wb.SheetNames.find((n) => n.toLowerCase() === target);
  const finalName = hit ?? wb.SheetNames[fallbackIndex];
  return finalName ? wb.Sheets[finalName]! : null;
}

function sheetToRows(ws: XLSX.WorkSheet): Row[] {
  return XLSX.utils.sheet_to_json<Row>(ws, {
    header: 1,
    blankrows: false,
    defval: null,
    raw: true,
  });
}

function findHeaderRow(rows: Row[], required: string[]): number {
  const need = required.map((s) => s.toLowerCase());
  for (let i = 0; i < rows.length; i++) {
    const cells = (rows[i] ?? []).map((c) => String(c ?? "").toLowerCase().trim());
    if (need.every((r) => cells.some((c) => c.includes(r)))) return i;
  }
  return -1;
}

interface TotalRow {
  action: string;
  total: number;
  good: number;
  bad: number;
}

function parseTotalSheet(ws: XLSX.WorkSheet, warnings: string[]): TotalRow[] {
  const rows = sheetToRows(ws);
  const headerIdx = findHeaderRow(rows, ["action", "total", "good", "bad"]);
  if (headerIdx < 0) {
    warnings.push('Sheet "Total": header row (Action / Total / Good / Bad) not found.');
    return [];
  }
  const header = (rows[headerIdx] ?? []).map((c) => String(c ?? "").toLowerCase().trim());
  const col = (name: string) => header.findIndex((h) => h.includes(name));
  const actionCol = col("action");
  const totalCol = col("total");
  const goodCol = col("good");
  const badCol = col("bad");

  const out: TotalRow[] = [];
  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i] ?? [];
    const action = String(r[actionCol] ?? "").trim();
    if (!action) continue;
    const total = Number(r[totalCol] ?? 0) || 0;
    const good = Number(r[goodCol] ?? 0) || 0;
    const bad = Number(r[badCol] ?? 0) || 0;
    out.push({ action, total, good, bad });
  }
  return out;
}

interface TeamRow {
  action: string;
  count: number;
  timestamps: number[];
}

function parseTeamSheet(ws: XLSX.WorkSheet, warnings: string[]): TeamRow[] {
  const rows = sheetToRows(ws);
  const headerIdx = findHeaderRow(rows, ["action", "number", "time"]);
  if (headerIdx < 0) {
    warnings.push('Sheet "Team": header row (Action / Number of actions / Time) not found.');
    return [];
  }
  const out: TeamRow[] = [];
  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i] ?? [];
    const action = String(r[0] ?? "").trim();
    if (!action) continue;
    const count = Number(r[1] ?? 0) || 0;
    const timestamps: number[] = [];
    for (let c = 2; c < r.length; c++) {
      const t = parseTimestampToSeconds(r[c]);
      if (t != null) timestamps.push(t);
    }
    out.push({ action, count, timestamps });
  }
  return out;
}

export async function parseTimeBreakdownXlsx(
  file: File,
  half: Half,
): Promise<ParseResult> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array", cellDates: false });
  const warnings: string[] = [];
  const unknownActions: string[] = [];

  const totalSheet = findSheet(wb, "Total", 0);
  const teamSheet = findSheet(wb, "Team", 1);
  if (!totalSheet) warnings.push('Sheet "Total" is missing — quality (Good/Bad) will default to 0.');
  if (!teamSheet) warnings.push('Sheet "Team" is missing — timestamps will be empty.');

  const totals = totalSheet ? parseTotalSheet(totalSheet, warnings) : [];
  const teams = teamSheet ? parseTeamSheet(teamSheet, warnings) : [];

  const teamByKey = new Map<string, TeamRow>();
  for (const t of teams) {
    const m = matchAction(t.action);
    if (m) teamByKey.set(m.key, t);
    else unknownActions.push(t.action);
  }

  const rows: ActionRow[] = [];
  const seen = new Set<string>();

  for (const tot of totals) {
    const def = matchAction(tot.action);
    if (!def) {
      unknownActions.push(tot.action);
      continue;
    }
    if (seen.has(def.key)) continue;
    seen.add(def.key);
    const team = teamByKey.get(def.key);
    if (tot.good + tot.bad !== tot.total) {
      warnings.push(
        `"${def.label}": Good (${tot.good}) + Bad (${tot.bad}) ≠ Total (${tot.total}).`,
      );
    }
    if (team && team.count !== tot.total) {
      warnings.push(
        `"${def.label}": Team-sheet count (${team.count}) ≠ Total-sheet total (${tot.total}).`,
      );
    }
    if (team && team.timestamps.length !== tot.total) {
      warnings.push(
        `"${def.label}": ${team.timestamps.length} timestamps for ${tot.total} actions.`,
      );
    }
    rows.push({
      action_key: def.key,
      action_label: def.label,
      category: def.category,
      total_count: tot.total,
      good_count: tot.good,
      bad_count: tot.bad,
      timestamps_seconds: team ? team.timestamps : [],
    });
  }

  // Team-only rows (no summary entry): still capture with count/timestamps.
  for (const t of teams) {
    const def = matchAction(t.action);
    if (!def || seen.has(def.key)) continue;
    seen.add(def.key);
    rows.push({
      action_key: def.key,
      action_label: def.label,
      category: def.category,
      total_count: t.count,
      good_count: 0,
      bad_count: 0,
      timestamps_seconds: t.timestamps,
    });
  }

  return {
    half,
    rows,
    warnings,
    unknownActions: Array.from(new Set(unknownActions)),
    sourceFilename: file.name,
  };
}
