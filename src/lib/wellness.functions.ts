import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission, requirePermission } from "@/lib/require-permission";
import {
  computeScore,
  normalizeQuestion,
  resolveMyPlayerId,
  toDbFields,
} from "@/lib/wellness.shared";
import type { QuestionInput, WellnessAnswerInput, WellnessQuestion } from "@/lib/wellness.shared";

export type {
  WellnessAnswerInput,
  WellnessQuestion,
  WellnessQuestionType,
} from "@/lib/wellness.shared";

/* -------------------- Questions Admin -------------------- */

export const listQuestions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { includeInactive?: boolean } | undefined) => input ?? {})
  .handler(async ({ data, context }): Promise<WellnessQuestion[]> => {
    const { supabase, userId } = context;
    if (data.includeInactive) {
      await requirePermission(supabase, userId, "wellness.manage");
    }
    let q = supabase
      .from("wellness_questions")
      .select("*")
      .order("sort_order", { ascending: true });
    if (!data.includeInactive) q = q.eq("is_active", true);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return (rows ?? []).map(normalizeQuestion);
  });

export const getQuestion = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }): Promise<WellnessQuestion> => {
    const { supabase } = context;
    const { data: row, error } = await supabase
      .from("wellness_questions")
      .select("*")
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) throw new Error("Question not found");
    return normalizeQuestion(row);
  });

export const createQuestion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: QuestionInput) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "wellness.manage");
    const { data: row, error } = await supabase
      .from("wellness_questions")
      .insert({ ...toDbFields(data), is_active: true, created_by: userId, updated_by: userId })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { id: row.id as string };
  });

export const updateQuestion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: QuestionInput & { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "wellness.manage");
    const { id, ...rest } = data;
    const { error } = await supabase
      .from("wellness_questions")
      .update({ ...toDbFields(rest), updated_by: userId })
      .eq("id", id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const toggleQuestion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string; is_active: boolean }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "wellness.manage");
    const { error } = await supabase
      .from("wellness_questions")
      .update({ is_active: data.is_active, updated_by: userId })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const reorderQuestions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { order: Array<{ id: string; sort_order: number }> }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "wellness.manage");
    for (const o of data.order) {
      const { error } = await supabase
        .from("wellness_questions")
        .update({ sort_order: o.sort_order, updated_by: userId })
        .eq("id", o.id);
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

/* -------------------- Submissions -------------------- */

export type WellnessSubmission = {
  id: string;
  player_id: string;
  submission_date: string;
  submitted_at: string;
  score: number | null;
  notes: string | null;
  answers: Array<{
    id: string;
    question_id: string;
    question_key: string;
    value: number;
    note: string | null;
  }>;
};

export const getMyTodaySubmission = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<WellnessSubmission | null> => {
    const { supabase, userId } = context;
    const playerId = await resolveMyPlayerId(supabase, userId);
    const today = new Date().toISOString().slice(0, 10);
    const { data: sub, error } = await supabase
      .from("wellness_submissions")
      .select("id,player_id,submission_date,submitted_at,score,notes")
      .eq("player_id", playerId)
      .eq("submission_date", today)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!sub) return null;
    const { data: ans, error: aErr } = await supabase
      .from("wellness_answers")
      .select("id,question_id,question_key,value,note")
      .eq("submission_id", sub.id);
    if (aErr) throw new Error(aErr.message);
    return { ...sub, answers: (ans ?? []) as WellnessSubmission["answers"] };
  });

export const submitWellness = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      answers: WellnessAnswerInput[];
      notes?: string | null;
      device_info?: Record<string, unknown>;
    }) => input,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const playerId = await resolveMyPlayerId(supabase, userId);
    const today = new Date().toISOString().slice(0, 10);

    // Per-player staff override (reopened / closed by staff for this date).
    const override = (await loadOverrides(supabase)).find(
      (e) => e.player_id === playerId && e.date === today,
    );
    if (override?.mode === "closed") {
      throw new Error("Staff closed today's wellness survey for you.");
    }

    // Daily submission window (configurable in Wellness settings).
    const { data: winRow } = await supabase
      .from("site_settings")
      .select("value")
      .eq("key", "wellness_window")
      .maybeSingle();
    const win = (winRow?.value ?? {}) as {
      start_time?: string;
      end_time?: string;
      timezone?: string;
    };
    if (win.start_time && win.end_time && override?.mode !== "open") {
      const { data: canManage } = await supabase.rpc("has_permission", {
        _user_id: userId,
        _permission_key: "wellness.manage",
      });
      if (!canManage) {
        const hhmm = new Intl.DateTimeFormat("en-GB", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
          timeZone: win.timezone || "UTC",
        }).format(new Date());
        if (hhmm < win.start_time) {
          throw new Error(`The wellness survey opens at ${win.start_time}.`);
        }
        if (hhmm >= win.end_time) {
          throw new Error(`Today's wellness survey closed at ${win.end_time}.`);
        }
      }
    }


    // Reject duplicate submission for today
    const { data: existing } = await supabase
      .from("wellness_submissions")
      .select("id")
      .eq("player_id", playerId)
      .eq("submission_date", today)
      .maybeSingle();
    if (existing) throw new Error("You already submitted wellness for today");

    // Every active question is mandatory.
    const { data: activeRows } = await supabase
      .from("wellness_questions")
      .select("*")
      .eq("is_active", true);
    const activeQuestions = (activeRows ?? []).map(normalizeQuestion);
    const answersById = new Map(data.answers.map((a) => [a.question_id, a]));
    const missing = activeQuestions
      .filter((q) => {
        const a = answersById.get(q.id);
        if (!a) return true;
        if (q.question_type === "text") return !a.note || !String(a.note).trim();
        return a.value === null || a.value === undefined;
      })
      .map((q) => q.label);
    if (missing.length > 0) {
      throw new Error(`Please answer all questions: ${missing.join(", ")}`);
    }

    const { score, thresholds } = await computeScore(supabase, data.answers);

    // Season (optional)
    const { data: seasonId } = await supabase.rpc("get_current_season");

    const { data: sub, error: subErr } = await supabase
      .from("wellness_submissions")
      .insert({
        player_id: playerId,
        season_id: seasonId ?? null,
        submission_date: today,
        score,
        score_version: "v1",
        notes: data.notes ?? null,
        device_info: (data.device_info ?? {}) as never,
        submitted_by: userId,
        updated_by: userId,
      })
      .select("id")
      .single();
    if (subErr) throw new Error(subErr.message);

    if (data.answers.length > 0) {
      const rows = data.answers.map((a) => ({
        submission_id: sub.id,
        question_id: a.question_id,
        question_key: a.question_key,
        value: a.value,
        note: a.note ?? null,
      }));
      const { error: ansErr } = await supabase.from("wellness_answers").insert(rows);
      if (ansErr) throw new Error(ansErr.message);
    }

    // Availability integration.
    // Precedence (strongest → weakest): injured > suspended > unavailable > modified_training > available.
    // Wellness may ONLY create/replace when current state is null, available, or modified_training,
    // and never overwrites a stronger state (injured / suspended / unavailable).
    let availability_state: "unavailable" | "modified_training" | null = null;
    if (score !== null) {
      if (score < thresholds.amber) availability_state = "unavailable";
      else if (score < thresholds.green) availability_state = "modified_training";
    }
    if (availability_state) {
      const { data: current } = await supabase.rpc("get_current_availability", {
        _player_id: playerId,
      });
      const cur = current as string | null;
      const canReplace = cur === null || cur === "available" || cur === "modified_training";
      // Skip when a stronger state is active, or when the state would not change.
      if (canReplace && cur !== availability_state) {
        await supabase.from("player_availability").insert({
          player_id: playerId,
          state: availability_state,
          source: "wellness",
          related_wellness_submission_id: sub.id,
          notes: `Auto: wellness score ${score}`,
          created_by: userId,
        });
      }
    }

    return { id: sub.id as string, score, availability_state };
  });

/* -------------------- History (self / staff) -------------------- */

export type WellnessAnswerBrief = {
  question_id: string;
  question_key: string;
  question_label: string | null;
  value: number;
};

export type WellnessHistoryRow = {
  id: string;
  player_id: string;
  submission_date: string;
  submitted_at: string;
  score: number | null;
  notes: string | null;
  answers: WellnessAnswerBrief[];
};

async function attachAnswers(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  rows: Array<{ id: string }>,
): Promise<Map<string, WellnessAnswerBrief[]>> {
  const map = new Map<string, WellnessAnswerBrief[]>();
  if (!rows.length) return map;
  const ids = rows.map((r) => r.id);
  const [answersRes, questionsRes] = await Promise.all([
    supabase
      .from("wellness_answers")
      .select("submission_id,question_id,question_key,value")
      .in("submission_id", ids),
    supabase.from("wellness_questions").select("id,label"),
  ]);
  if (answersRes.error) throw new Error(answersRes.error.message);
  if (questionsRes.error) throw new Error(questionsRes.error.message);
  const labels = new Map<string, string>();
  for (const q of (questionsRes.data ?? []) as Array<{ id: string; label: string }>) {
    labels.set(q.id, q.label);
  }
  for (const a of (answersRes.data ?? []) as Array<{
    submission_id: string;
    question_id: string;
    question_key: string;
    value: number;
  }>) {
    const list = map.get(a.submission_id) ?? [];
    list.push({
      question_id: a.question_id,
      question_key: a.question_key,
      question_label: labels.get(a.question_id) ?? null,
      value: Number(a.value),
    });
    map.set(a.submission_id, list);
  }
  return map;
}

export const getMyWellnessHistory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: { limit?: number; fromDate?: string; toDate?: string } | undefined) => input ?? {},
  )
  .handler(async ({ data, context }): Promise<WellnessHistoryRow[]> => {
    const { supabase, userId } = context;
    const playerId = await resolveMyPlayerId(supabase, userId);
    let q = supabase
      .from("wellness_submissions")
      .select("id,player_id,submission_date,submitted_at,score,notes")
      .eq("player_id", playerId)
      .order("submission_date", { ascending: false });
    if (data.fromDate) q = q.gte("submission_date", data.fromDate);
    if (data.toDate) q = q.lte("submission_date", data.toDate);
    const { data: rows, error } = await q.limit(data.limit ?? 60);
    if (error) throw new Error(error.message);
    const answerMap = await attachAnswers(supabase, rows ?? []);
    return ((rows ?? []) as Array<Omit<WellnessHistoryRow, "answers">>).map((r) => ({
      ...r,
      answers: answerMap.get(r.id) ?? [],
    }));
  });

export const getPlayerWellnessHistory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { playerId: string; limit?: number }) => input)
  .handler(async ({ data, context }): Promise<WellnessHistoryRow[]> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["wellness.view", "wellness.manage"]);
    const { data: rows, error } = await supabase
      .from("wellness_submissions")
      .select("id,player_id,submission_date,submitted_at,score,notes")
      .eq("player_id", data.playerId)
      .order("submission_date", { ascending: false })
      .limit(data.limit ?? 60);
    if (error) throw new Error(error.message);
    const answerMap = await attachAnswers(supabase, rows ?? []);
    return ((rows ?? []) as Array<Omit<WellnessHistoryRow, "answers">>).map((r) => ({
      ...r,
      answers: answerMap.get(r.id) ?? [],
    }));
  });

/* -------------------- Team Dashboard -------------------- */

export type TeamWellnessRow = {
  player_id: string;
  full_name: string;
  jersey_number: number | null;
  primary_position: string | null;
  submitted: boolean;
  score: number | null;
  submission_id: string | null;
  band: "green" | "amber" | "red" | null;
  answers: WellnessAnswerBrief[];
  avg7: number | null;
  prev7: number | null;
  trend: "improving" | "stable" | "declining" | null;
};

export type TeamWellnessDashboard = {
  date: string;
  thresholds: { green: number; amber: number };
  totals: {
    players: number;
    submitted: number;
    missing: number;
    red: number;
    amber: number;
    green: number;
    avg_score: number | null;
  };
  rows: TeamWellnessRow[];
};

export const getTeamWellnessDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { date?: string } | undefined) => input ?? {})
  .handler(async ({ data, context }): Promise<TeamWellnessDashboard> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["wellness.view", "wellness.manage"]);

    const date = data.date ?? new Date().toISOString().slice(0, 10);
    // 14-day window ending at `date` for trend calculation
    const endTs = new Date(date + "T00:00:00Z").getTime();
    const dayMs = 86400000;
    const from14 = new Date(endTs - 13 * dayMs).toISOString().slice(0, 10);

    const [playersRes, subsRes, trendSubsRes, settingRes] = await Promise.all([
      supabase
        .from("players")
        .select("id,full_name,first_name,last_name,jersey_number,primary_position")
        .is("deleted_at", null)
        .order("last_name"),
      supabase
        .from("wellness_submissions")
        .select("id,player_id,score")
        .eq("submission_date", date),
      supabase
        .from("wellness_submissions")
        .select("player_id,submission_date,score")
        .gte("submission_date", from14)
        .lte("submission_date", date),
      supabase.from("site_settings").select("value").eq("key", "wellness_scoring").maybeSingle(),
    ]);
    if (playersRes.error) throw new Error(playersRes.error.message);
    if (subsRes.error) throw new Error(subsRes.error.message);
    if (trendSubsRes.error) throw new Error(trendSubsRes.error.message);
    const cfg = (settingRes.data?.value ?? {}) as {
      thresholds?: { green?: number; amber?: number };
    };
    const thresholds = {
      green: Number(cfg.thresholds?.green ?? 75),
      amber: Number(cfg.thresholds?.amber ?? 50),
    };

    const subMap = new Map<string, { id: string; score: number | null }>();
    for (const s of (subsRes.data ?? []) as Array<{
      id: string;
      player_id: string;
      score: number | null;
    }>) {
      subMap.set(s.player_id, { id: s.id, score: s.score });
    }

    // Compute rolling 7-day (recent) vs previous 7-day per player
    const cutoff7 = new Date(endTs - 6 * dayMs).toISOString().slice(0, 10);
    const trendMap = new Map<
      string,
      { sum7: number; n7: number; sumPrev: number; nPrev: number }
    >();
    for (const s of (trendSubsRes.data ?? []) as Array<{
      player_id: string;
      submission_date: string;
      score: number | null;
    }>) {
      if (s.score === null) continue;
      const bucket = trendMap.get(s.player_id) ?? { sum7: 0, n7: 0, sumPrev: 0, nPrev: 0 };
      if (s.submission_date >= cutoff7) {
        bucket.sum7 += Number(s.score);
        bucket.n7 += 1;
      } else {
        bucket.sumPrev += Number(s.score);
        bucket.nPrev += 1;
      }
      trendMap.set(s.player_id, bucket);
    }

    const answerMap = await attachAnswers(
      supabase,
      Array.from(subMap.values()).map((s) => ({ id: s.id })),
    );

    let scoreSum = 0;
    let scoreCount = 0;
    let red = 0;
    let amber = 0;
    let green = 0;

    const rows: TeamWellnessRow[] = (playersRes.data ?? []).map(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (p: any) => {
        const sub = subMap.get(p.id);
        let band: TeamWellnessRow["band"] = null;
        if (sub && sub.score !== null) {
          scoreSum += Number(sub.score);
          scoreCount += 1;
          if (sub.score < thresholds.amber) {
            band = "red";
            red += 1;
          } else if (sub.score < thresholds.green) {
            band = "amber";
            amber += 1;
          } else {
            band = "green";
            green += 1;
          }
        }
        const t = trendMap.get(p.id);
        const avg7 = t && t.n7 > 0 ? Math.round((t.sum7 / t.n7) * 100) / 100 : null;
        const prev7 = t && t.nPrev > 0 ? Math.round((t.sumPrev / t.nPrev) * 100) / 100 : null;
        let trend: TeamWellnessRow["trend"] = null;
        if (avg7 !== null && prev7 !== null) {
          const d = avg7 - prev7;
          trend = d > 3 ? "improving" : d < -3 ? "declining" : "stable";
        }
        return {
          player_id: p.id,
          full_name: p.full_name || `${p.first_name} ${p.last_name}`.trim(),
          jersey_number: p.jersey_number,
          primary_position: p.primary_position,
          submitted: !!sub,
          score: sub?.score ?? null,
          submission_id: sub?.id ?? null,
          band,
          answers: sub ? (answerMap.get(sub.id) ?? []) : [],
          avg7,
          prev7,
          trend,
        };
      },
    );

    return {
      date,
      thresholds,
      totals: {
        players: rows.length,
        submitted: subMap.size,
        missing: rows.length - subMap.size,
        red,
        amber,
        green,
        avg_score: scoreCount > 0 ? Math.round((scoreSum / scoreCount) * 100) / 100 : null,
      },
      rows,
    };
  });

/* -------------------- Submission Window Settings -------------------- */

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export type WellnessWindow = {
  start_time: string; // "HH:mm"
  end_time: string; // "HH:mm"
  timezone: string; // IANA tz name (informational)
  reminder_interval_minutes: number; // min minutes between reminder pushes per player
  max_reminders_per_day: number; // 0 = unlimited
};

const DEFAULT_WINDOW: WellnessWindow = {
  start_time: "05:00",
  end_time: "11:00",
  timezone: "UTC",
  reminder_interval_minutes: 10,
  max_reminders_per_day: 0,
};

function clampInt(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

export const getWellnessWindow = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<WellnessWindow> => {
    const { supabase } = context;
    const { data, error } = await supabase
      .from("site_settings")
      .select("value")
      .eq("category", "system")
      .eq("key", "wellness_window")
      .maybeSingle();
    if (error) throw new Error(error.message);
    const v = (data?.value ?? {}) as Partial<WellnessWindow>;
    return {
      start_time: TIME_RE.test(v.start_time ?? "")
        ? (v.start_time as string)
        : DEFAULT_WINDOW.start_time,
      end_time: TIME_RE.test(v.end_time ?? "") ? (v.end_time as string) : DEFAULT_WINDOW.end_time,
      timezone: (v.timezone as string) || DEFAULT_WINDOW.timezone,
      reminder_interval_minutes: clampInt(
        v.reminder_interval_minutes,
        5,
        180,
        DEFAULT_WINDOW.reminder_interval_minutes,
      ),
      max_reminders_per_day: clampInt(
        v.max_reminders_per_day,
        0,
        50,
        DEFAULT_WINDOW.max_reminders_per_day,
      ),
    };
  });

export const setWellnessWindow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: WellnessWindow) => {
    if (!TIME_RE.test(input.start_time)) throw new Error("Invalid start time (HH:mm)");
    if (!TIME_RE.test(input.end_time)) throw new Error("Invalid end time (HH:mm)");
    if (input.end_time <= input.start_time)
      throw new Error("End time must be greater than start time");
    return {
      ...input,
      reminder_interval_minutes: clampInt(input.reminder_interval_minutes, 5, 180, 10),
      max_reminders_per_day: clampInt(input.max_reminders_per_day, 0, 50, 0),
    };
  })
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "wellness.manage");
    const { data: existing } = await supabase
      .from("site_settings")
      .select("id")
      .eq("category", "system")
      .eq("key", "wellness_window")
      .maybeSingle();
    if (existing) {
      const { error } = await supabase
        .from("site_settings")
        .update({ value: data, updated_by: userId })
        .eq("id", existing.id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabase.from("site_settings").insert({
        category: "system",
        key: "wellness_window",
        value: data,
        description: "Daily wellness submission window",
        is_secret: false,
        created_by: userId,
        updated_by: userId,
      });
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

/* -------------------- Delete Question -------------------- */

export const deleteQuestion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "wellness.manage");
    const { count, error: cErr } = await supabase
      .from("wellness_answers")
      .select("id", { count: "exact", head: true })
      .eq("question_id", data.id);
    if (cErr) throw new Error(cErr.message);
    if ((count ?? 0) > 0) {
      throw new Error(
        "This question has submissions and cannot be deleted. Deactivate it instead.",
      );
    }
    const { error } = await supabase.from("wellness_questions").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/* -------------------- Admin: reopen / close / edit answers -------------------- */

export type WellnessAccessOverride = {
  player_id: string;
  date: string;
  mode: "open" | "closed";
};

const OVERRIDE_KEY = "wellness_access_overrides";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function loadOverrides(supabase: any): Promise<WellnessAccessOverride[]> {
  const { data } = await supabase
    .from("site_settings")
    .select("value")
    .eq("category", "system")
    .eq("key", OVERRIDE_KEY)
    .maybeSingle();
  const raw = (data?.value ?? {}) as { entries?: WellnessAccessOverride[] };
  const today = new Date().toISOString().slice(0, 10);
  // Drop stale entries (past dates) to keep the setting small.
  return (raw.entries ?? []).filter((e) => e && e.date >= today);
}

async function saveOverrides(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  userId: string,
  entries: WellnessAccessOverride[],
) {
  const { data: existing } = await supabase
    .from("site_settings")
    .select("id")
    .eq("category", "system")
    .eq("key", OVERRIDE_KEY)
    .maybeSingle();
  const value = { entries };
  if (existing) {
    const { error } = await supabase
      .from("site_settings")
      .update({ value, updated_by: userId })
      .eq("id", existing.id);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase.from("site_settings").insert({
      category: "system",
      key: OVERRIDE_KEY,
      value,
      description: "Per-player wellness submission overrides (reopen / close)",
      is_secret: false,
      created_by: userId,
      updated_by: userId,
    });
    if (error) throw new Error(error.message);
  }
}

/** Per-player overrides for a date (staff view). */
export const getWellnessOverrides = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { date?: string } | undefined) => input ?? {})
  .handler(async ({ data, context }): Promise<WellnessAccessOverride[]> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["wellness.view", "wellness.manage"]);
    const date = data.date ?? new Date().toISOString().slice(0, 10);
    return (await loadOverrides(supabase)).filter((e) => e.date === date);
  });

/**
 * Reopen the survey for one or more players on a date: deletes their existing
 * submission (if any) and grants an override so they can answer again even
 * after the daily window has closed.
 */
export const reopenWellnessForPlayers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { player_ids: string[]; date?: string }) => {
    if (!input.player_ids?.length) throw new Error("Select at least one player");
    return input;
  })
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "wellness.manage");
    const date = data.date ?? new Date().toISOString().slice(0, 10);

    const { data: subs, error: sErr } = await supabase
      .from("wellness_submissions")
      .select("id")
      .eq("submission_date", date)
      .in("player_id", data.player_ids);
    if (sErr) throw new Error(sErr.message);
    const ids = (subs ?? []).map((s: { id: string }) => s.id);
    if (ids.length > 0) {
      const { error: aErr } = await supabase
        .from("wellness_answers")
        .delete()
        .in("submission_id", ids);
      if (aErr) throw new Error(aErr.message);
      const { error: dErr } = await supabase.from("wellness_submissions").delete().in("id", ids);
      if (dErr) throw new Error(dErr.message);
    }

    const kept = (await loadOverrides(supabase)).filter(
      (e) => !(e.date === date && data.player_ids.includes(e.player_id)),
    );
    const next: WellnessAccessOverride[] = [
      ...kept,
      ...data.player_ids.map((player_id) => ({ player_id, date, mode: "open" as const })),
    ];
    await saveOverrides(supabase, userId, next);

    return { ok: true, reopened: data.player_ids.length, cleared_submissions: ids.length };
  });

/** Close the survey for specific players on a date (blocks submitting). */
export const closeWellnessForPlayers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { player_ids: string[]; date?: string }) => {
    if (!input.player_ids?.length) throw new Error("Select at least one player");
    return input;
  })
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "wellness.manage");
    const date = data.date ?? new Date().toISOString().slice(0, 10);
    const kept = (await loadOverrides(supabase)).filter(
      (e) => !(e.date === date && data.player_ids.includes(e.player_id)),
    );
    await saveOverrides(supabase, userId, [
      ...kept,
      ...data.player_ids.map((player_id) => ({ player_id, date, mode: "closed" as const })),
    ]);
    return { ok: true, closed: data.player_ids.length };
  });

/** Remove any per-player override, returning the players to the normal window. */
export const clearWellnessOverrides = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { player_ids: string[]; date?: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "wellness.manage");
    const date = data.date ?? new Date().toISOString().slice(0, 10);
    const kept = (await loadOverrides(supabase)).filter(
      (e) => !(e.date === date && data.player_ids.includes(e.player_id)),
    );
    await saveOverrides(supabase, userId, kept);
    return { ok: true };
  });

/** Staff edit of an existing submission's answers; recomputes the score. */
export const adminUpdateWellnessSubmission = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: { submission_id: string; answers: WellnessAnswerInput[]; notes?: string | null }) => {
      if (!input.submission_id) throw new Error("Missing submission");
      return input;
    },
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "wellness.manage");

    const { data: sub, error: sErr } = await supabase
      .from("wellness_submissions")
      .select("id")
      .eq("id", data.submission_id)
      .maybeSingle();
    if (sErr) throw new Error(sErr.message);
    if (!sub) throw new Error("Submission not found");

    const { score } = await computeScore(supabase, data.answers);

    for (const a of data.answers) {
      const { error } = await supabase
        .from("wellness_answers")
        .update({ value: a.value, note: a.note ?? null })
        .eq("submission_id", data.submission_id)
        .eq("question_id", a.question_id);
      if (error) throw new Error(error.message);
    }

    const { error: uErr } = await supabase
      .from("wellness_submissions")
      .update(
        data.notes === undefined
          ? { score, updated_by: userId }
          : { score, notes: data.notes, updated_by: userId },
      )
      .eq("id", data.submission_id);
    if (uErr) throw new Error(uErr.message);

    return { ok: true, score };
  });
