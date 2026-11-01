import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission } from "@/lib/require-permission";
import {
  normalizeSrpeWindow,
  srpeWindowFor,
  type SrpeWindowConfig,
} from "@/lib/srpe-window.shared";
import {
  classifyLoadData,
  type LoadDataQuality,
  type LoadReliability,
} from "@/lib/load-reliability.shared";


export type SrpeSessionType = "training" | "match";
export type LoadVariant = "combined" | "training" | "match";

/* -------------------- Types -------------------- */

export type SrpeSessionQueueItem = {
  session_id: string;
  session_date: string;
  session_type: SrpeSessionType;
  title: string;
  duration_minutes: number | null;
  attendance_status: string;
  submitted: boolean;
  rpe: number | null;
  session_load: number | null;
  submitted_at: string | null;
  can_edit: boolean;
  edit_locked_reason: string | null;
  /** Real session start/end from the live timer (ISO), for display. */
  started_at: string | null;
  ended_at: string | null;
  /** Survey open/close instants (ISO), for display. */
  opens_at: string | null;
  closes_at: string | null;
};


export type SrpeExcludedQueueItem = {
  session_id: string;
  session_date: string;
  session_type: SrpeSessionType;
  title: string;
  reason: "injured" | "unavailable" | "suspended" | "out_of_window";
  detail: string;
};

export type SrpeQueueResponse = {
  items: SrpeSessionQueueItem[];
  excluded: SrpeExcludedQueueItem[];
  edit_window_hours: number;
  submission_days: number;
};

export type SrpeSubmissionRow = {
  id: string;
  player_id: string;
  player_name: string;
  attendance_session_id: string | null;
  session_date: string;
  session_type: SrpeSessionType;
  duration_minutes: number;
  rpe: number;
  session_load: number;
  notes: string | null;
  submitted_at: string;
};

export type LoadDailyPoint = { date: string; load: number };
export type LoadWeeklyPoint = { week: string; load: number; sessions: number };

export type LoadMetrics = {
  totals: { sessions: number; total_load: number };
  acute_7d: number;
  chronic_28d: number;
  chronic_daily_avg: number;
  acwr: number | null;
  weekly_load: number;
  monotony: number | null;
  strain: number | null;
  risk: {
    acwr_flag: "low" | "ok" | "high" | "very_high" | null;
    monotony_flag: "ok" | "high" | null;
    overall: "low" | "moderate" | "high";
  };
  daily: LoadDailyPoint[];
  weekly: LoadWeeklyPoint[];
};

export type PlayerLoadAnalytics = {
  combined: LoadMetrics;
  training: LoadMetrics;
  match: LoadMetrics;
  recent: SrpeSubmissionRow[];
  data_quality: LoadDataQuality;
  reliability: LoadReliability;
};

export type TeamLoadDashboardRow = {
  player_id: string;
  player_name: string;
  jersey_number: number | null;
  acute_7d: number;
  chronic_28d: number;
  chronic_daily_avg: number;
  acwr: number | null;
  monotony: number | null;
  strain: number | null;
  weekly_load: number;
  risk: "low" | "moderate" | "high";
  data_quality: LoadDataQuality;
  reliability: LoadReliability;
};

export type TeamLoadVariantDashboard = {
  team_avg_acute: number;
  team_avg_chronic: number;
  team_avg_acwr: number | null;
  high_risk_count: number;
  moderate_risk_count: number;
  rows: TeamLoadDashboardRow[];
};

export type TeamLoadDashboard = {
  combined: TeamLoadVariantDashboard;
  training: TeamLoadVariantDashboard;
  match: TeamLoadVariantDashboard;
};

/* -------------------- Helpers -------------------- */

function isoDaysAgo(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}
function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}
function isoWeek(dateStr: string): string {
  const d = new Date(dateStr + "T00:00:00Z");
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = (target.getUTCDay() + 6) % 7;
  target.setUTCDate(target.getUTCDate() - dayNum + 3);
  const firstThursday = new Date(Date.UTC(target.getUTCFullYear(), 0, 4));
  const week =
    1 +
    Math.round(
      ((target.getTime() - firstThursday.getTime()) / 86400000 -
        3 +
        ((firstThursday.getUTCDay() + 6) % 7)) /
        7,
    );
  return `${target.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}
function currentIsoWeek(): string {
  return isoWeek(todayIso());
}
function computeAcwr(acute7d: number, chronic28d: number): number | null {
  if (chronic28d <= 0) return null;
  const chronicDaily = chronic28d / 28;
  const acuteDaily = acute7d / 7;
  if (chronicDaily <= 0) return null;
  return Math.round((acuteDaily / chronicDaily) * 100) / 100;
}
function computeMonotony(dailyLoads: number[]): number | null {
  const n = dailyLoads.length;
  if (n < 2) return null;
  const mean = dailyLoads.reduce((a, b) => a + b, 0) / n;
  if (mean <= 0) return null;
  const variance = dailyLoads.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / n;
  const stdev = Math.sqrt(variance);
  if (stdev <= 0) return null;
  return Math.round((mean / stdev) * 100) / 100;
}
function acwrFlag(acwr: number | null) {
  if (acwr === null) return null;
  if (acwr < 0.8) return "low" as const;
  if (acwr <= 1.3) return "ok" as const;
  if (acwr <= 1.5) return "high" as const;
  return "very_high" as const;
}
function monotonyFlag(m: number | null) {
  if (m === null) return null;
  return m >= 2 ? ("high" as const) : ("ok" as const);
}

/* -------------------- Data quality (reliability of the graph) -------------------- */

const QUALITY_WINDOW_DAYS = 28;

/**
 * Expected days = days the player was present/late in a non-deleted session.
 * Answered days = days with at least one sRPE submission.
 */
function buildDataQuality(
  submissionDates: string[],
  expectedDates: Set<string>,
): LoadDataQuality {
  const cutoff = isoDaysAgo(QUALITY_WINDOW_DAYS - 1);
  const inWindow = submissionDates.filter((d) => d >= cutoff).sort();
  const answeredSet = new Set(inWindow);
  const answeredDays = answeredSet.size;
  const expectedDays = expectedDates.size;
  let answeredExpected = 0;
  for (const d of expectedDates) if (answeredSet.has(d)) answeredExpected += 1;
  const compliance = expectedDays > 0 ? Math.min(1, answeredExpected / expectedDays) : 0;

  const first = inWindow[0];
  const last = inWindow[inWindow.length - 1];
  const spanDays =
    first && last
      ? Math.round(
          (Date.parse(`${last}T00:00:00Z`) - Date.parse(`${first}T00:00:00Z`)) / 86400000,
        ) + 1
      : 0;

  const perWeek = new Map<string, number>();
  for (const d of inWindow) {
    const w = isoWeek(d);
    perWeek.set(w, (perWeek.get(w) ?? 0) + 1);
  }
  let weeksCovered = 0;
  for (const n of perWeek.values()) if (n >= 2) weeksCovered += 1;

  return { expectedDays, answeredDays, compliance, spanDays, weeksCovered };
}

type AttendanceExpectedRow = {
  player_id: string;
  session: { session_date: string } | null;
};

/** Days each player was expected to submit sRPE, within the quality window. */
async function loadExpectedDays(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  playerIds: string[],
): Promise<Map<string, Set<string>>> {
  const out = new Map<string, Set<string>>();
  if (playerIds.length === 0) return out;
  const from = isoDaysAgo(QUALITY_WINDOW_DAYS - 1);
  const { data, error } = await supabase
    .from("attendance_records")
    .select("player_id,session:attendance_sessions!inner(session_date,deleted_at)")
    .in("player_id", playerIds)
    .in("status", ["present", "late"])
    .is("session.deleted_at", null)
    .gte("session.session_date", from);
  if (error) throw new Error(error.message);
  for (const r of ((data ?? []) as unknown as AttendanceExpectedRow[])) {
    if (!r.session) continue;
    const set = out.get(r.player_id) ?? new Set<string>();
    set.add(r.session.session_date);
    out.set(r.player_id, set);
  }
  return out;
}
function overallRisk(acwr: number | null, m: number | null): "low" | "moderate" | "high" {
  const af = acwrFlag(acwr);
  const mf = monotonyFlag(m);
  if (af === "very_high") return "high";
  if (af === "low" || af === "high" || mf === "high") return "moderate";
  return "low";
}

/* -------------------- Training Load settings -------------------- */

const DEFAULT_SUBMISSION_DAYS = 30;
const DEFAULT_EDIT_WINDOW_HOURS = 48;

async function loadTrainingLoadSettings(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
): Promise<{ submission_days: number; edit_window_hours: number }> {
  const { data, error } = await supabase
    .from("site_settings")
    .select("key,value")
    .in("key", ["training_load_submission_days", "training_load_edit_window_hours"]);
  if (error) throw new Error(error.message);
  let days = DEFAULT_SUBMISSION_DAYS;
  let hours = DEFAULT_EDIT_WINDOW_HOURS;
  for (const row of (data ?? []) as Array<{
    key: string;
    value: { days?: number; hours?: number } | null;
  }>) {
    if (row.key === "training_load_submission_days") {
      const v = Number(row.value?.days);
      if (Number.isFinite(v) && v > 0) days = Math.min(365, Math.round(v));
    } else if (row.key === "training_load_edit_window_hours") {
      const v = Number(row.value?.hours);
      if (Number.isFinite(v) && v >= 0) hours = Math.min(24 * 30, Math.round(v));
    }
  }
  return { submission_days: days, edit_window_hours: hours };
}

export const getTrainingLoadSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    return loadTrainingLoadSettings(context.supabase);
  });

/* -------------------- sRPE survey open/close window -------------------- */

export type SrpeWindow = SrpeWindowConfig;

async function loadSrpeWindow(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
): Promise<SrpeWindow> {
  const { data, error } = await supabase
    .from("site_settings")
    .select("value")
    .eq("key", "srpe_window")
    .maybeSingle();
  if (error) throw new Error(error.message);
  return normalizeSrpeWindow(data?.value);
}

export const getSrpeWindow = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<SrpeWindow> => loadSrpeWindow(context.supabase));

export const setSrpeWindow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: SrpeWindow) => {
    if (!Number.isFinite(input.delay_minutes) || input.delay_minutes < 0)
      throw new Error("Opening delay must be 0 minutes or more");
    if (!Number.isFinite(input.cutoff_hours) || input.cutoff_hours <= 0)
      throw new Error("Closing time must be more than 0 hours");
    if (!Number.isFinite(input.reminder_interval_minutes) || input.reminder_interval_minutes < 10)
      throw new Error("Reminder interval must be at least 10 minutes");
    return normalizeSrpeWindow(input);
  })

  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["srpe.manage", "settings.manage"]);
    const { data: existing } = await supabase
      .from("site_settings")
      .select("id")
      .eq("key", "srpe_window")
      .maybeSingle();
    if (existing) {
      const { error } = await supabase
        .from("site_settings")
        .update({ value: data, updated_by: userId })
        .eq("id", existing.id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabase.from("site_settings").insert({
        category: "notifications_behavior",
        key: "srpe_window",
        value: data,
        description: "sRPE survey open/close window relative to session end",
        is_secret: false,
        created_by: userId,
        updated_by: userId,
      });
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });



/* -------------------- Availability helper -------------------- */

const BLOCKING_STATES = new Set(["injured", "unavailable", "suspended"]);

type AvailRow = {
  state: string;
  effective_from: string;
  effective_to: string | null;
};

function availabilityForDate(availabilities: AvailRow[], sessionDate: string): AvailRow | null {
  // session_date is "YYYY-MM-DD"; effective_* are ISO timestamps.
  const dayEnd = new Date(sessionDate + "T23:59:59.999Z").getTime();
  const dayStart = new Date(sessionDate + "T00:00:00.000Z").getTime();
  let best: AvailRow | null = null;
  let bestFrom = -Infinity;
  for (const a of availabilities) {
    const from = new Date(a.effective_from).getTime();
    const to = a.effective_to ? new Date(a.effective_to).getTime() : Infinity;
    if (from <= dayEnd && to > dayStart && from >= bestFrom) {
      best = a;
      bestFrom = from;
    }
  }
  return best;
}

/* -------------------- Player self: queue -------------------- */

export const getMySrpeQueue = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<SrpeQueueResponse> => {
    const { supabase, userId } = context;

    const [settings, srpeWin] = await Promise.all([
      loadTrainingLoadSettings(supabase),
      loadSrpeWindow(supabase),
    ]);

    // Locate player row for the caller
    const { data: player, error: playerErr } = await supabase
      .from("players")
      .select("id")
      .eq("profile_id", userId)
      .is("deleted_at", null)
      .maybeSingle();
    if (playerErr) throw new Error(playerErr.message);
    if (!player) {
      return {
        items: [],
        excluded: [],
        edit_window_hours: settings.edit_window_hours,
        submission_days: settings.submission_days,
      };
    }

    // Manager override permission
    const { data: canManage } = await supabase.rpc("has_permission", {
      _user_id: userId,
      _permission_key: "srpe.manage",
    });
    const canOverrideEdit = !!canManage;

    const today = todayIso();
    // Sessions can end just before midnight, so look back a day and let the
    // configured open/close window decide what is actually ratable.
    const from = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    // Sessions an admin reopened may be older than the normal look-back.
    const recentIso = new Date(Date.now() - 45 * 86_400_000).toISOString().slice(0, 10);

    const [recordsRes, availRes] = await Promise.all([
      supabase
        .from("attendance_records")
        .select(
          "status,session:attendance_sessions!inner(id,session_date,session_type,title,duration_minutes,started_at,ended_at,srpe_reopened_until,deleted_at)",
        )

        .eq("player_id", player.id)
        .in("status", ["present", "late"])
        .is("session.deleted_at", null)
        .gte("session.session_date", recentIso)
        .lte("session.session_date", today),
      supabase
        .from("player_availability")
        .select("state,effective_from,effective_to")
        .eq("player_id", player.id)
        .is("deleted_at", null),
    ]);
    if (recordsRes.error) throw new Error(recordsRes.error.message);
    if (availRes.error) throw new Error(availRes.error.message);

    type Rec = {
      status: string;
      session: {
        id: string;
        session_date: string;
        session_type: SrpeSessionType;
        title: string;
        duration_minutes: number | null;
        started_at: string | null;
        ended_at: string | null;
        srpe_reopened_until: string | null;
      };
    };


    const rows = (recordsRes.data ?? []) as unknown as Rec[];
    const availabilities = (availRes.data ?? []) as AvailRow[];
    const sessionIds = rows.map((r) => r.session.id);

    const { data: subs, error: subErr } = sessionIds.length
      ? await supabase
          .from("srpe_submissions")
          .select("id,attendance_session_id,rpe,session_load,submitted_at")
          .eq("player_id", player.id)
          .in("attendance_session_id", sessionIds)
      : { data: [], error: null };
    if (subErr) throw new Error(subErr.message);
    const subMap = new Map<
      string,
      { id: string; rpe: number; session_load: number | null; submitted_at: string }
    >();
    for (const s of (subs ?? []) as Array<{
      id: string;
      attendance_session_id: string;
      rpe: number;
      session_load: number | null;
      submitted_at: string;
    }>) {
      if (s.attendance_session_id) subMap.set(s.attendance_session_id, s);
    }

    const now = Date.now();
    const items: SrpeSessionQueueItem[] = [];
    const excluded: SrpeExcludedQueueItem[] = [];

    for (const r of rows) {
      const avail = availabilityForDate(availabilities, r.session.session_date);
      if (avail && BLOCKING_STATES.has(avail.state)) {
        excluded.push({
          session_id: r.session.id,
          session_date: r.session.session_date,
          session_type: r.session.session_type,
          title: r.session.title,
          reason: avail.state as "injured" | "unavailable" | "suspended",
          detail: `Player was ${avail.state.replace("_", " ")} on ${r.session.session_date}.`,
        });
        continue;
      }
      const sub = subMap.get(r.session.id);
      let canEdit = true;
      let editLockedReason: string | null = null;
      if (sub && !canOverrideEdit && settings.edit_window_hours > 0) {
        const ageHours = (now - new Date(sub.submitted_at).getTime()) / 3_600_000;
        if (ageHours > settings.edit_window_hours) {
          canEdit = false;
          editLockedReason = `Editing closed — ${settings.edit_window_hours}h window ended.`;
        }
      }
      if (sub && !canOverrideEdit && settings.edit_window_hours === 0) {
        canEdit = false;
        editLockedReason = "Editing disabled by admin.";
      }
      // Session duration comes from the live session timer, so a session that
      // has not been ended yet has no duration and cannot be rated. It appears
      // in the queue as soon as the coach ends it.
      if (!r.session.duration_minutes || r.session.duration_minutes <= 0) continue;

      // Configurable open/close window relative to the real session end.
      const { opensAt, closesAt } = srpeWindowFor(r.session, srpeWin);
      // Older sessions only stay visible while their window (or an admin
      // reopen) is still active — otherwise they'd clutter the queue forever.
      if (r.session.session_date < from && now > closesAt && !sub) continue;
      if (!canOverrideEdit && !sub && (now < opensAt || now > closesAt)) {
        const when = new Date(now < opensAt ? opensAt : closesAt).toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        });
        excluded.push({
          session_id: r.session.id,
          session_date: r.session.session_date,
          session_type: r.session.session_type,
          title: r.session.title,
          reason: "out_of_window",
          detail: now < opensAt ? `Survey opens at ${when}.` : `Survey closed at ${when}.`,
        });
        continue;
      }

      items.push({
        session_id: r.session.id,
        session_date: r.session.session_date,
        session_type: r.session.session_type,
        title: r.session.title,
        duration_minutes: r.session.duration_minutes,
        attendance_status: r.status,
        submitted: !!sub,
        rpe: sub?.rpe ?? null,
        session_load: sub?.session_load ?? null,
        submitted_at: sub?.submitted_at ?? null,
        can_edit: canEdit,
        edit_locked_reason: editLockedReason,
        started_at: r.session.started_at ?? null,
        ended_at: r.session.ended_at ?? null,
        opens_at: opensAt > 0 ? new Date(opensAt).toISOString() : null,
        closes_at: new Date(closesAt).toISOString(),
      });

    }

    items.sort((a, b) => (a.session_date < b.session_date ? 1 : -1));
    excluded.sort((a, b) => (a.session_date < b.session_date ? 1 : -1));

    return {
      items,
      excluded,
      edit_window_hours: settings.edit_window_hours,
      submission_days: settings.submission_days,
    };
  });

/* -------------------- Submit sRPE -------------------- */

export const submitSrpe = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: { attendance_session_id: string; rpe: number; notes?: string | null }) => input,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (data.rpe < 1 || data.rpe > 10 || !Number.isFinite(data.rpe)) {
      throw new Error("RPE must be between 1 and 10");
    }

    const [settings, srpeWin] = await Promise.all([
      loadTrainingLoadSettings(supabase),
      loadSrpeWindow(supabase),
    ]);
    const today = todayIso();

    // Load session (title, date, type, duration)
    const { data: session, error: sErr } = await supabase
      .from("attendance_sessions")
      .select("id,session_date,session_type,duration_minutes,ended_at,srpe_reopened_until,season_id,deleted_at")
      .eq("id", data.attendance_session_id)
      .maybeSingle();
    if (sErr) throw new Error(sErr.message);
    if (!session || session.deleted_at) throw new Error("Session not found");
    if (!session.duration_minutes || session.duration_minutes <= 0) {
      throw new Error(
        "This session hasn't been ended yet. The coach must end the live session so its real duration is recorded before RPE can be submitted.",
      );
    }

    // Manager override permission (edit window + late submission bypass)
    const { data: canManage } = await supabase.rpc("has_permission", {
      _user_id: userId,
      _permission_key: "srpe.manage",
    });
    const canOverrideEdit = !!canManage;

    // Submission window — configurable: opens N minutes after the session ends
    // and closes H hours later.
    if (!canOverrideEdit) {
      if (session.session_date > today) {
        throw new Error("Cannot submit RPE for a future session.");
      }
      const { opensAt, closesAt } = srpeWindowFor(session, srpeWin);
      const now = Date.now();
      if (now < opensAt) {
        throw new Error(
          `The sRPE survey for this session is not open yet — it opens ${srpeWin.delay_minutes} minutes after the session ends.`,
        );
      }
      if (now > closesAt) {
        throw new Error(
          `Submission closed — the sRPE survey closed ${srpeWin.cutoff_hours}h after the session ended.`,
        );
      }
    }


    // Locate caller's player row
    const { data: player, error: pErr } = await supabase
      .from("players")
      .select("id")
      .eq("profile_id", userId)
      .is("deleted_at", null)
      .maybeSingle();
    if (pErr) throw new Error(pErr.message);
    if (!player) throw new Error("Only players can submit RPE for themselves");

    // (canOverrideEdit already resolved above)

    // Verify the player actually attended
    const { data: attendance, error: aErr } = await supabase
      .from("attendance_records")
      .select("status")
      .eq("session_id", session.id)
      .eq("player_id", player.id)
      .maybeSingle();
    if (aErr) throw new Error(aErr.message);
    if (!attendance || (attendance.status !== "present" && attendance.status !== "late")) {
      throw new Error("You must be marked present or late to submit RPE for this session");
    }

    // Availability check on session date
    const { data: availRows, error: avErr } = await supabase
      .from("player_availability")
      .select("state,effective_from,effective_to")
      .eq("player_id", player.id)
      .is("deleted_at", null);
    if (avErr) throw new Error(avErr.message);
    const avail = availabilityForDate(
      (availRows ?? []) as AvailRow[],
      session.session_date as string,
    );
    if (avail && BLOCKING_STATES.has(avail.state)) {
      throw new Error(
        `RPE cannot be submitted — you were ${avail.state.replace("_", " ")} on ${session.session_date}.`,
      );
    }

    // Edit-window enforcement (only for player-initiated updates)
    const { data: existing, error: exErr } = await supabase
      .from("srpe_submissions")
      .select("id,submitted_at")
      .eq("player_id", player.id)
      .eq("attendance_session_id", session.id)
      .maybeSingle();
    if (exErr) throw new Error(exErr.message);
    if (existing && !canOverrideEdit) {
      if (settings.edit_window_hours === 0) {
        throw new Error("Editing disabled — please contact your coach.");
      }
      const ageHours =
        (Date.now() - new Date(existing.submitted_at as string).getTime()) / 3_600_000;
      if (ageHours > settings.edit_window_hours) {
        throw new Error(
          `Editing closed — the ${settings.edit_window_hours}h edit window has ended.`,
        );
      }
    }

    // Upsert on unique(player_id, session_date, session_type, attendance_session_id)
    const payload = {
      player_id: player.id,
      season_id: session.season_id,
      attendance_session_id: session.id,
      session_date: session.session_date,
      session_type: session.session_type as SrpeSessionType,
      duration_minutes: session.duration_minutes,
      rpe: Math.round(data.rpe),
      notes: data.notes ?? null,
      submitted_by: userId,
      updated_by: userId,
    };

    const { error: upErr } = await supabase.from("srpe_submissions").upsert(payload, {
      onConflict: "player_id,session_date,session_type,attendance_session_id",
    });
    if (upErr) throw new Error(upErr.message);
    return { ok: true };
  });

/* -------------------- Session-level admin view -------------------- */

export const listSessionSrpe = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { sessionId: string }) => input)
  .handler(async ({ data, context }): Promise<SrpeSubmissionRow[]> => {
    const { supabase, userId } = context;
    // Staff-only keys: players hold "load.view", so it must NOT appear here —
    // this returns every teammate's RPE values and names for a session.
    await requireAnyPermission(supabase, userId, [
      "srpe.view",
      "srpe.manage",
      "attendance.view",
      "attendance.manage",
    ]);

    const { data: rows, error } = await supabase
      .from("srpe_submissions")
      .select(
        "id,player_id,attendance_session_id,session_date,session_type,duration_minutes,rpe,session_load,notes,submitted_at,player:players!inner(full_name)",
      )
      .eq("attendance_session_id", data.sessionId)
      .order("submitted_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (
      (rows ?? []) as unknown as Array<
        Omit<SrpeSubmissionRow, "player_name"> & { player: { full_name: string } }
      >
    ).map((r) => ({
      id: r.id,
      player_id: r.player_id,
      player_name: r.player.full_name,
      attendance_session_id: r.attendance_session_id,
      session_date: r.session_date,
      session_type: r.session_type,
      duration_minutes: r.duration_minutes,
      rpe: r.rpe,
      session_load: Number(r.session_load ?? 0),
      notes: r.notes,
      submitted_at: r.submitted_at,
    }));
  });

/* -------------------- Metric builders (single-pass) -------------------- */

type SubLite = {
  session_date: string;
  session_type: SrpeSessionType;
  session_load: number;
};

function buildMetricsFor(subs: SubLite[]): LoadMetrics {
  // Daily loads for last 30 days (dense)
  const byDate = new Map<string, number>();
  let totalLoad = 0;
  for (const s of subs) {
    byDate.set(s.session_date, (byDate.get(s.session_date) ?? 0) + s.session_load);
    totalLoad += s.session_load;
  }
  const daily: LoadDailyPoint[] = [];
  for (let i = 29; i >= 0; i--) {
    const d = isoDaysAgo(i);
    daily.push({ date: d, load: Math.round((byDate.get(d) ?? 0) * 100) / 100 });
  }

  // Weekly loads (last 12 ISO weeks)
  const wkMap = new Map<string, { load: number; sessions: number }>();
  for (const s of subs) {
    const w = isoWeek(s.session_date);
    const cur = wkMap.get(w) ?? { load: 0, sessions: 0 };
    cur.load += s.session_load;
    cur.sessions += 1;
    wkMap.set(w, cur);
  }
  const weekly: LoadWeeklyPoint[] = Array.from(wkMap.entries())
    .map(([week, v]) => ({
      week,
      load: Math.round(v.load * 100) / 100,
      sessions: v.sessions,
    }))
    .sort((a, b) => a.week.localeCompare(b.week))
    .slice(-12);

  const cutoff7 = isoDaysAgo(6);
  const cutoff28 = isoDaysAgo(27);
  let acute = 0;
  let chronic = 0;
  for (const s of subs) {
    if (s.session_date >= cutoff28) chronic += s.session_load;
    if (s.session_date >= cutoff7) acute += s.session_load;
  }

  const currentWeek = currentIsoWeek();
  const weeklyLoad = wkMap.get(currentWeek)?.load ?? 0;

  // Monotony over last 7 daily loads
  const last7 = daily.slice(-7).map((d) => d.load);
  const monotony = computeMonotony(last7);
  const acwr = computeAcwr(acute, chronic);
  // Strain = trailing-7d load × monotony (spec: use acute, not calendar week)
  const strain = monotony !== null ? Math.round(acute * monotony * 100) / 100 : null;

  return {
    totals: { sessions: subs.length, total_load: Math.round(totalLoad) },
    acute_7d: Math.round(acute),
    chronic_28d: Math.round(chronic),
    chronic_daily_avg: Math.round((chronic / 28) * 100) / 100,
    acwr,
    weekly_load: Math.round(weeklyLoad),
    monotony,
    strain,
    risk: {
      acwr_flag: acwrFlag(acwr),
      monotony_flag: monotonyFlag(monotony),
      overall: overallRisk(acwr, monotony),
    },
    daily,
    weekly,
  };
}

/* -------------------- Player Load Analytics (single-pass) -------------------- */

export const getPlayerLoadAnalytics = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { playerId: string }) => input)
  .handler(async ({ data, context }): Promise<PlayerLoadAnalytics> => {
    const { supabase, userId } = context;
    // A player may view their OWN load analytics; anything else is staff-only.
    // Players hold "load.view", so it must NOT appear in the staff keys.
    const { data: ownPlayer } = await supabase
      .from("players")
      .select("id")
      .eq("profile_id", userId)
      .is("deleted_at", null)
      .maybeSingle();
    if (ownPlayer?.id !== data.playerId) {
      await requireAnyPermission(supabase, userId, [
        "srpe.view",
        "srpe.manage",
        "players.view",
        "players.manage",
      ]);
    }

    const from = isoDaysAgo(90);
    const { data: rows, error } = await supabase
      .from("srpe_submissions")
      .select(
        "id,player_id,attendance_session_id,session_date,session_type,duration_minutes,rpe,session_load,notes,submitted_at",
      )
      .eq("player_id", data.playerId)
      .gte("session_date", from)
      .order("session_date", { ascending: true });
    if (error) throw new Error(error.message);

    const subs = (
      (rows ?? []) as Array<{
        id: string;
        player_id: string;
        attendance_session_id: string | null;
        session_date: string;
        session_type: SrpeSessionType;
        duration_minutes: number;
        rpe: number;
        session_load: number | null;
        notes: string | null;
        submitted_at: string;
      }>
    ).map((r) => ({ ...r, session_load: Number(r.session_load ?? 0) }));

    const combinedSubs: SubLite[] = subs.map((s) => ({
      session_date: s.session_date,
      session_type: s.session_type,
      session_load: s.session_load,
    }));
    const trainingSubs = combinedSubs.filter((s) => s.session_type === "training");
    const matchSubs = combinedSubs.filter((s) => s.session_type === "match");

    const recent: SrpeSubmissionRow[] = subs
      .slice(-20)
      .reverse()
      .map((s) => ({
        id: s.id,
        player_id: s.player_id,
        player_name: "",
        attendance_session_id: s.attendance_session_id,
        session_date: s.session_date,
        session_type: s.session_type,
        duration_minutes: s.duration_minutes,
        rpe: s.rpe,
        session_load: s.session_load,
        notes: s.notes,
        submitted_at: s.submitted_at,
      }));

    const expected = await loadExpectedDays(supabase, [data.playerId]);
    const quality = buildDataQuality(
      combinedSubs.map((s) => s.session_date),
      expected.get(data.playerId) ?? new Set<string>(),
    );

    return {
      combined: buildMetricsFor(combinedSubs),
      training: buildMetricsFor(trainingSubs),
      match: buildMetricsFor(matchSubs),
      recent,
      data_quality: quality,
      reliability: classifyLoadData(quality),
    };
  });

/* -------------------- Team Dashboard (single-pass) -------------------- */

const EMPTY_QUALITY: LoadDataQuality = {
  expectedDays: 0,
  answeredDays: 0,
  compliance: 0,
  spanDays: 0,
  weeksCovered: 0,
};

function buildTeamVariant(
  players: Array<{ id: string; full_name: string; jersey_number: number | null }>,
  subs: Array<{ player_id: string; session_date: string; session_load: number }>,
  qualityByPlayer: Map<string, LoadDataQuality>,
): TeamLoadVariantDashboard {
  const cutoff7 = isoDaysAgo(6);
  const currentWeek = currentIsoWeek();

  type Agg = { acute: number; chronic: number; weekly: number; daily: Map<string, number> };
  const map = new Map<string, Agg>();
  for (const p of players) {
    map.set(p.id, { acute: 0, chronic: 0, weekly: 0, daily: new Map() });
  }
  for (const s of subs) {
    const a = map.get(s.player_id);
    if (!a) continue;
    a.chronic += s.session_load;
    if (s.session_date >= cutoff7) a.acute += s.session_load;
    if (isoWeek(s.session_date) === currentWeek) a.weekly += s.session_load;
    a.daily.set(s.session_date, (a.daily.get(s.session_date) ?? 0) + s.session_load);
  }

  const rows: TeamLoadDashboardRow[] = players.map((p) => {
    const a = map.get(p.id)!;
    const last7: number[] = [];
    for (let i = 6; i >= 0; i--) {
      last7.push(a.daily.get(isoDaysAgo(i)) ?? 0);
    }
    const monotony = computeMonotony(last7);
    const acwr = computeAcwr(a.acute, a.chronic);
    // Strain = trailing-7d (acute) × monotony
    const strain = monotony !== null ? Math.round(a.acute * monotony * 100) / 100 : null;
    const quality = qualityByPlayer.get(p.id) ?? EMPTY_QUALITY;
    return {
      player_id: p.id,
      player_name: p.full_name,
      jersey_number: p.jersey_number,
      acute_7d: Math.round(a.acute),
      chronic_28d: Math.round(a.chronic),
      chronic_daily_avg: Math.round((a.chronic / 28) * 100) / 100,
      acwr,
      monotony,
      strain,
      weekly_load: Math.round(a.weekly),
      risk: overallRisk(acwr, monotony),
      data_quality: quality,
      reliability: classifyLoadData(quality),
    };
  });

  const withData = rows.filter((r) => r.chronic_28d > 0 || r.acute_7d > 0);
  const teamAvgAcute =
    withData.length > 0
      ? Math.round(withData.reduce((s, r) => s + r.acute_7d, 0) / withData.length)
      : 0;
  const teamAvgChronic =
    withData.length > 0
      ? Math.round(withData.reduce((s, r) => s + r.chronic_28d, 0) / withData.length)
      : 0;
  const acwrs = withData.map((r) => r.acwr).filter((v): v is number => v !== null);
  const teamAvgAcwr =
    acwrs.length > 0
      ? Math.round((acwrs.reduce((a, b) => a + b, 0) / acwrs.length) * 100) / 100
      : null;

  return {
    team_avg_acute: teamAvgAcute,
    team_avg_chronic: teamAvgChronic,
    team_avg_acwr: teamAvgAcwr,
    high_risk_count: rows.filter((r) => r.risk === "high").length,
    moderate_risk_count: rows.filter((r) => r.risk === "moderate").length,
    rows: rows.sort((a, b) => b.acute_7d - a.acute_7d),
  };
}

export const getTeamLoadDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<TeamLoadDashboard> => {
    const { supabase, userId } = context;
    // Staff-only keys: players hold "load.view", so it must NOT appear here —
    // this dashboard lists every squad member's load by name.
    await requireAnyPermission(supabase, userId, [
      "srpe.view",
      "srpe.manage",
      "players.view",
      "players.manage",
    ]);

    const from = isoDaysAgo(28);
    const [subsRes, playersRes] = await Promise.all([
      supabase
        .from("srpe_submissions")
        .select("player_id,session_date,session_type,session_load")
        .gte("session_date", from),
      supabase.from("players").select("id,full_name,jersey_number").is("deleted_at", null),
    ]);
    if (subsRes.error) throw new Error(subsRes.error.message);
    if (playersRes.error) throw new Error(playersRes.error.message);

    const players = (playersRes.data ?? []) as Array<{
      id: string;
      full_name: string;
      jersey_number: number | null;
    }>;
    const allSubs = (
      (subsRes.data ?? []) as Array<{
        player_id: string;
        session_date: string;
        session_type: SrpeSessionType;
        session_load: number | null;
      }>
    ).map((s) => ({
      player_id: s.player_id,
      session_date: s.session_date,
      session_type: s.session_type,
      session_load: Number(s.session_load ?? 0),
    }));

    const trainingSubs = allSubs.filter((s) => s.session_type === "training");
    const matchSubs = allSubs.filter((s) => s.session_type === "match");

    // Reliability is a property of the player's answering behaviour, so it is
    // computed once from all submissions and reused for every variant.
    const expected = await loadExpectedDays(
      supabase,
      players.map((p) => p.id),
    );
    const datesByPlayer = new Map<string, string[]>();
    for (const s of allSubs) {
      const list = datesByPlayer.get(s.player_id) ?? [];
      list.push(s.session_date);
      datesByPlayer.set(s.player_id, list);
    }
    const qualityByPlayer = new Map<string, LoadDataQuality>();
    for (const p of players) {
      qualityByPlayer.set(
        p.id,
        buildDataQuality(datesByPlayer.get(p.id) ?? [], expected.get(p.id) ?? new Set<string>()),
      );
    }

    return {
      combined: buildTeamVariant(players, allSubs, qualityByPlayer),
      training: buildTeamVariant(players, trainingSubs, qualityByPlayer),
      match: buildTeamVariant(players, matchSubs, qualityByPlayer),
    };
  });

/* -------------------- Daily responses board (staff) -------------------- */

export type DailySrpeBoardSession = {
  id: string;
  title: string;
  session_type: SrpeSessionType;
  duration_minutes: number | null;
  ended_at: string | null;
};

export type DailySrpeBoardRow = {
  player_id: string;
  player_name: string;
  jersey_number: number | null;
  session_id: string;
  attendance_status: string;
  submitted: boolean;
  rpe: number | null;
  duration_minutes: number | null;
  session_load: number | null;
  notes: string | null;
  submitted_at: string | null;
};

export type DailySrpeBoard = {
  date: string;
  sessions: DailySrpeBoardSession[];
  rows: DailySrpeBoardRow[];
  answered: number;
  expected: number;
};

/**
 * Day-level answer sheet: every player marked present/late in a session on the
 * selected date, with their sRPE answer (or "pending" when they haven't
 * answered). Lets staff review exactly who answered and what they reported.
 */
export const getDailySrpeBoard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { date?: string } | undefined) => ({
    date: /^\d{4}-\d{2}-\d{2}$/.test(String(input?.date ?? ""))
      ? String(input?.date)
      : todayIso(),
  }))
  .handler(async ({ data, context }): Promise<DailySrpeBoard> => {
    const { supabase, userId } = context;
    // Staff-only keys: players hold "load.view", so it must NOT appear here —
    // this board shows who answered and what each teammate reported.
    await requireAnyPermission(supabase, userId, [
      "srpe.view",
      "srpe.manage",
      "load.manage",
    ]);

    // 1) Sessions on the selected day.
    const { data: sRows, error: sErr } = await supabase
      .from("attendance_sessions")
      .select("id,title,session_type,duration_minutes,ended_at")
      .eq("session_date", data.date)
      .is("deleted_at", null)
      .order("created_at", { ascending: true });
    if (sErr) throw new Error(sErr.message);
    const sessions = (sRows ?? []) as unknown as DailySrpeBoardSession[];
    if (sessions.length === 0) {
      return { date: data.date, sessions: [], rows: [], answered: 0, expected: 0 };
    }
    const sessionIds = sessions.map((s) => s.id);

    // 2) Attendees (present/late = expected respondents) + their submissions.
    const [attRes, subRes] = await Promise.all([
      supabase
        .from("attendance_records")
        .select("player_id,session_id,status")
        .in("session_id", sessionIds)
        .in("status", ["present", "late"]),
      supabase
        .from("srpe_submissions")
        .select(
          "player_id,attendance_session_id,rpe,duration_minutes,session_load,notes,submitted_at",
        )
        .in("attendance_session_id", sessionIds),
    ]);
    if (attRes.error) throw new Error(attRes.error.message);
    if (subRes.error) throw new Error(subRes.error.message);

    const attendees = (attRes.data ?? []) as Array<{
      player_id: string;
      session_id: string;
      status: string;
    }>;
    type SubRow = {
      player_id: string;
      attendance_session_id: string | null;
      rpe: number;
      duration_minutes: number;
      session_load: number | null;
      notes: string | null;
      submitted_at: string;
    };
    const subByKey = new Map<string, SubRow>();
    for (const s of (subRes.data ?? []) as SubRow[]) {
      if (s.attendance_session_id) subByKey.set(`${s.attendance_session_id}:${s.player_id}`, s);
    }

    // 3) Player directory for names / shirt numbers.
    const playerIds = Array.from(new Set(attendees.map((a) => a.player_id)));
    const { data: pRows, error: pErr } = await supabase
      .from("players")
      .select("id,full_name,jersey_number")
      .in(
        "id",
        playerIds.length > 0 ? playerIds : ["00000000-0000-0000-0000-000000000000"],
      );
    if (pErr) throw new Error(pErr.message);
    const directory = new Map(
      ((pRows ?? []) as Array<{ id: string; full_name: string; jersey_number: number | null }>).map(
        (p) => [p.id, p],
      ),
    );

    const rows: DailySrpeBoardRow[] = attendees.map((a) => {
      const sub = subByKey.get(`${a.session_id}:${a.player_id}`);
      const p = directory.get(a.player_id);
      return {
        player_id: a.player_id,
        player_name: p?.full_name ?? "Unknown",
        jersey_number: p?.jersey_number ?? null,
        session_id: a.session_id,
        attendance_status: a.status,
        submitted: !!sub,
        rpe: sub?.rpe ?? null,
        duration_minutes: sub?.duration_minutes ?? null,
        session_load: sub ? Number(sub.session_load ?? 0) : null,
        notes: sub?.notes ?? null,
        submitted_at: sub?.submitted_at ?? null,
      };
    });
    // Answered first, then alphabetical — pending players stand out at a glance.
    rows.sort((a, b) =>
      a.submitted === b.submitted
        ? a.player_name.localeCompare(b.player_name)
        : a.submitted
          ? -1
          : 1,
    );

    return {
      date: data.date,
      sessions,
      rows,
      answered: rows.filter((r) => r.submitted).length,
      expected: rows.length,
    };
  });

/* -------------------- Admin: reopen a session's RPE survey -------------------- */

export type ReopenSrpeResult = {
  session_id: string;
  reopened_until: string;
  pending: number;
  notified: number;
  without_push: number;
};

/**
 * Reopens a closed session's RPE survey for `hours` more hours and pushes a
 * reminder to every attendee who still hasn't answered. Used when a coach ends
 * a session late and the normal window has already elapsed.
 */
export const reopenSessionSrpe = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { session_id: string; hours?: number }) => ({
    session_id: String(input.session_id),
    hours:
      Number.isFinite(Number(input.hours)) && Number(input.hours) > 0
        ? Math.min(24 * 14, Math.round(Number(input.hours)))
        : 24,
  }))
  .handler(async ({ data, context }): Promise<ReopenSrpeResult> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["srpe.manage", "load.manage"]);

    const { data: session, error: sErr } = await supabase
      .from("attendance_sessions")
      .select("id,title,session_type,session_date,duration_minutes,deleted_at")
      .eq("id", data.session_id)
      .maybeSingle();
    if (sErr) throw new Error(sErr.message);
    if (!session || session.deleted_at) throw new Error("Session not found");
    if (!session.duration_minutes || session.duration_minutes <= 0) {
      throw new Error("End the session first so its real duration is recorded.");
    }

    const reopenedUntil = new Date(Date.now() + data.hours * 3_600_000).toISOString();
    const { error: uErr } = await supabase
      .from("attendance_sessions")
      .update({ srpe_reopened_until: reopenedUntil })
      .eq("id", session.id);
    if (uErr) throw new Error(uErr.message);

    // Attendees who still owe an answer.
    const [attRes, subRes] = await Promise.all([
      supabase
        .from("attendance_records")
        .select("player_id")
        .eq("session_id", session.id)
        .in("status", ["present", "late"]),
      supabase
        .from("srpe_submissions")
        .select("player_id")
        .eq("attendance_session_id", session.id),
    ]);
    if (attRes.error) throw new Error(attRes.error.message);
    if (subRes.error) throw new Error(subRes.error.message);
    const answered = new Set(
      ((subRes.data ?? []) as Array<{ player_id: string }>).map((s) => s.player_id),
    );
    const pendingPlayers = Array.from(
      new Set(
        ((attRes.data ?? []) as Array<{ player_id: string }>)
          .map((a) => a.player_id)
          .filter((id) => !answered.has(id)),
      ),
    );
    if (pendingPlayers.length === 0) {
      return {
        session_id: session.id,
        reopened_until: reopenedUntil,
        pending: 0,
        notified: 0,
        without_push: 0,
      };
    }

    const { data: playerRows } = await supabase
      .from("players")
      .select("profile_id")
      .in("id", pendingPlayers)
      .is("deleted_at", null);
    const userIds = Array.from(
      new Set(
        ((playerRows ?? []) as Array<{ profile_id: string | null }>)
          .map((p) => p.profile_id)
          .filter((v): v is string => !!v),
      ),
    );

    const label = (session.title as string | null)?.trim() || session.session_type || "session";
    const title = "RPE survey reopened";
    const message = `Please submit your RPE for ${label} (${session.session_date}). Open until ${new Date(reopenedUntil).toLocaleString()}.`;

    let notified = 0;
    if (userIds.length > 0) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { notifyUserIdsPersonalized } = await import("@/lib/push-triggers.server");

      const { data: subs } = await supabaseAdmin
        .from("push_subscriptions")
        .select("user_id")
        .in("user_id", userIds)
        .is("deleted_at", null);
      notified = new Set(
        ((subs ?? []) as Array<{ user_id: string }>).map((s) => s.user_id),
      ).size;

      await notifyUserIdsPersonalized(userIds, (first) => ({
        title: `${first}, rate ${label}`,
        body: message,
        url: `/training-load/submit?session=${session.id}`,
        tag: `srpe-${session.id}`,
      }));

      await supabaseAdmin.from("notifications").insert(
        userIds.map((uid) => ({
          recipient_user_id: uid,
          type: "srpe_reminder" as const,
          channel: "push" as const,
          module_key: "srpe" as const,
          title,
          message,
          related_type: "attendance_session",
          related_id: session.id,
          status: "sent" as const,
          sent_at: new Date().toISOString(),
        })),
      );
    }

    return {
      session_id: session.id,
      reopened_until: reopenedUntil,
      pending: pendingPlayers.length,
      notified,
      without_push: Math.max(0, userIds.length - notified),
    };
  });
