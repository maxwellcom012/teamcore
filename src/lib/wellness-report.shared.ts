// Wellness PDF report — pure aggregation logic.
// No I/O, no React, no DB. Shared between the server function (raw data)
// and the client-side PDF builder.

export type WellnessReportMode = "daily" | "weekly" | "monthly";

export interface WellnessReportRange {
  from: string; // YYYY-MM-DD (UTC)
  to: string; // YYYY-MM-DD (UTC)
  span: string; // "3 – 9 August 2026"
  label: string; // "Weekly report · 3 – 9 August 2026"
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

const DAY_MS = 86_400_000;

function parseDay(date: string): Date {
  return new Date(`${date}T00:00:00Z`);
}

function fmtDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

function formatSpan(from: string, to: string): string {
  const [fy, fm, fd] = from.split("-").map(Number);
  const [ty, tm, td] = to.split("-").map(Number);
  if (from === to) return `${fd} ${MONTHS[fm - 1]} ${fy}`;
  if (fy === ty && fm === tm) return `${fd} – ${td} ${MONTHS[fm - 1]} ${fy}`;
  if (fy === ty) return `${fd} ${MONTHS[fm - 1]} – ${td} ${MONTHS[tm - 1]} ${fy}`;
  return `${fd} ${MONTHS[fm - 1]} ${fy} – ${td} ${MONTHS[tm - 1]} ${ty}`;
}

const MODE_LABEL: Record<WellnessReportMode, string> = {
  daily: "Daily report",
  weekly: "Weekly report",
  monthly: "Monthly report",
};

/** Resolve a report mode + any date into an exact UTC date range. */
export function resolveReportRange(
  mode: WellnessReportMode,
  date: string,
): WellnessReportRange {
  let from = date;
  let to = date;

  if (mode === "weekly") {
    const day = parseDay(date);
    const dow = day.getUTCDay(); // 0 = Sunday
    const sinceMonday = (dow + 6) % 7; // Monday = 0
    const monday = new Date(day.getTime() - sinceMonday * DAY_MS);
    const sunday = new Date(monday.getTime() + 6 * DAY_MS);
    from = fmtDay(monday);
    to = fmtDay(sunday);
  } else if (mode === "monthly") {
    const [y, m] = date.split("-").map(Number);
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate(); // day 0 of next month
    from = `${y}-${pad2(m)}-01`;
    to = `${y}-${pad2(m)}-${pad2(lastDay)}`;
  }

  const span =
    mode === "monthly"
      ? `${MONTHS[Number(from.split("-")[1]) - 1]} ${from.split("-")[0]}`
      : formatSpan(from, to);
  return { from, to, span, label: `${MODE_LABEL[mode]} · ${span}` };
}

/** Short human date for the daily series table: "Mon 3 Aug". */
export function formatSeriesDate(date: string): string {
  const d = parseDay(date);
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()].slice(0, 3)}`;
}

// ---------------------------------------------------------------------------
// Bands & rounding
// ---------------------------------------------------------------------------

export type WellnessBand = "green" | "amber" | "red";

export interface WellnessReportThresholds {
  green: number;
  amber: number;
}

export function bandForScore(
  score: number | null,
  thresholds: WellnessReportThresholds,
): WellnessBand | null {
  if (score === null) return null;
  if (score < thresholds.amber) return "red";
  if (score < thresholds.green) return "amber";
  return "green";
}

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

// ---------------------------------------------------------------------------
// Raw data (returned by the server function)
// ---------------------------------------------------------------------------

export interface WellnessReportPlayer {
  player_id: string;
  full_name: string;
  jersey_number: number | null;
  primary_position: string | null;
}

export interface WellnessReportAnswer {
  question_id: string;
  value: number;
}

export interface WellnessReportSubmission {
  id: string;
  player_id: string;
  submission_date: string;
  score: number | null;
  answers: WellnessReportAnswer[];
}

export interface WellnessReportQuestion {
  id: string;
  label: string;
  scale_min: number;
  scale_max: number;
}

export interface WellnessReportData {
  mode: WellnessReportMode;
  range: WellnessReportRange;
  thresholds: WellnessReportThresholds;
  questions: WellnessReportQuestion[];
  players: WellnessReportPlayer[];
  submissions: WellnessReportSubmission[];
}

// ---------------------------------------------------------------------------
// View model (consumed by the PDF builder)
// ---------------------------------------------------------------------------

export interface WellnessQuestionAverage {
  question_id: string;
  label: string;
  scale: string; // "1–5"
  average: number | null;
}

export interface WellnessPlayerReportRow {
  player_id: string;
  full_name: string;
  jersey_number: number | null;
  primary_position: string | null;
  submissions_count: number;
  score: number | null; // daily: the day's score; range: average score
  band: WellnessBand | null;
  question_values: Record<string, number | null>; // daily: answer; range: average
}

export interface WellnessDailySeriesRow {
  date: string;
  submissions: number;
  avg_score: number | null;
}

export interface WellnessReportViewModel {
  mode: WellnessReportMode;
  range: WellnessReportRange;
  thresholds: WellnessReportThresholds;
  questions: WellnessReportQuestion[];
  summary: {
    players: number;
    submissions: number;
    missing: number | null; // daily only
    avg_score: number | null;
    green: number;
    amber: number;
    red: number;
  };
  question_averages: WellnessQuestionAverage[];
  player_rows: WellnessPlayerReportRow[];
  daily_series: WellnessDailySeriesRow[]; // empty for daily mode
}

function comparePlayers(a: WellnessReportPlayer, b: WellnessReportPlayer): number {
  const ja = a.jersey_number;
  const jb = b.jersey_number;
  if (ja !== null && jb !== null && ja !== jb) return ja - jb;
  if (ja !== null && jb === null) return -1;
  if (ja === null && jb !== null) return 1;
  return a.full_name.localeCompare(b.full_name);
}

function average(values: number[]): number | null {
  if (values.length === 0) return null;
  return round1(values.reduce((a, b) => a + b, 0) / values.length);
}

/** Aggregate raw report data into the PDF-ready view model. */
export function buildWellnessReport(data: WellnessReportData): WellnessReportViewModel {
  const { mode, range, thresholds, questions, players, submissions } = data;

  const byPlayer = new Map<string, WellnessReportSubmission[]>();
  for (const s of submissions) {
    const list = byPlayer.get(s.player_id) ?? [];
    list.push(s);
    byPlayer.set(s.player_id, list);
  }

  const player_rows: WellnessPlayerReportRow[] = [...players]
    .sort(comparePlayers)
    .map((p) => {
      const subs = byPlayer.get(p.player_id) ?? [];
      const scores = subs.filter((s) => s.score !== null).map((s) => Number(s.score));
      const score =
        subs.length === 0
          ? null
          : mode === "daily"
            ? (subs[0]?.score ?? null)
            : average(scores);

      const question_values: Record<string, number | null> = {};
      for (const q of questions) {
        const vals: number[] = [];
        for (const s of subs) {
          const a = s.answers.find((x) => x.question_id === q.id);
          if (a) vals.push(Number(a.value));
        }
        question_values[q.id] =
          vals.length === 0 ? null : mode === "daily" ? round1(vals[0]) : average(vals);
      }

      return {
        player_id: p.player_id,
        full_name: p.full_name,
        jersey_number: p.jersey_number,
        primary_position: p.primary_position,
        submissions_count: subs.length,
        score,
        band: bandForScore(score, thresholds),
        question_values,
      };
    });

  const question_averages: WellnessQuestionAverage[] = questions.map((q) => {
    const vals: number[] = [];
    for (const s of submissions) {
      const a = s.answers.find((x) => x.question_id === q.id);
      if (a) vals.push(Number(a.value));
    }
    return {
      question_id: q.id,
      label: q.label,
      scale: `${q.scale_min}–${q.scale_max}`,
      average: average(vals),
    };
  });

  const allScores = submissions.filter((s) => s.score !== null).map((s) => Number(s.score));
  const avg_score = average(allScores);

  let green = 0;
  let amber = 0;
  let red = 0;
  if (mode === "daily") {
    for (const s of submissions) {
      const b = bandForScore(s.score, thresholds);
      if (b === "green") green += 1;
      else if (b === "amber") amber += 1;
      else if (b === "red") red += 1;
    }
  } else {
    for (const r of player_rows) {
      if (r.band === "green") green += 1;
      else if (r.band === "amber") amber += 1;
      else if (r.band === "red") red += 1;
    }
  }

  const daily_series: WellnessDailySeriesRow[] = [];
  if (mode !== "daily") {
    const byDate = new Map<string, { n: number; sum: number; scored: number }>();
    for (const s of submissions) {
      const bucket = byDate.get(s.submission_date) ?? { n: 0, sum: 0, scored: 0 };
      bucket.n += 1;
      if (s.score !== null) {
        bucket.sum += Number(s.score);
        bucket.scored += 1;
      }
      byDate.set(s.submission_date, bucket);
    }
    for (const [date, b] of Array.from(byDate.entries()).sort(([a], [c]) =>
      a.localeCompare(c),
    )) {
      daily_series.push({
        date,
        submissions: b.n,
        avg_score: b.scored > 0 ? round1(b.sum / b.scored) : null,
      });
    }
  }

  return {
    mode,
    range,
    thresholds,
    questions,
    summary: {
      players: players.length,
      submissions: submissions.length,
      missing: mode === "daily" ? players.length - submissions.length : null,
      avg_score,
      green,
      amber,
      red,
    },
    question_averages,
    player_rows,
    daily_series,
  };
}
