import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission, requirePermission } from "@/lib/require-permission";

export type WellnessQuestionType = "scale" | "numeric" | "text" | "boolean";

export type WellnessQuestion = {
  id: string;
  key: string;
  label: string;
  description: string | null;
  scale_min: number;
  scale_max: number;
  weight: number;
  invert: boolean;
  is_active: boolean;
  sort_order: number;
  question_type: WellnessQuestionType;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  config: Record<string, any>;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalizeQuestion(row: any): WellnessQuestion {
  const cfg = (row.config ?? {}) as Record<string, unknown>;
  const t = (cfg.question_type as string | undefined) ?? "scale";
  const question_type: WellnessQuestionType =
    t === "numeric" || t === "text" || t === "boolean" ? t : "scale";
  return {
    id: row.id,
    key: row.key,
    label: row.label,
    description: row.description ?? null,
    scale_min: row.scale_min,
    scale_max: row.scale_max,
    weight: Number(row.weight ?? 1),
    invert: !!row.invert,
    is_active: !!row.is_active,
    sort_order: row.sort_order ?? 0,
    question_type,
    config: cfg,
  };
}

/* -------------------- Questions Admin -------------------- */

export const listQuestions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { includeInactive?: boolean } | undefined) => input ?? {})
  .handler(async ({ data, context }): Promise<WellnessQuestion[]> => {
    const { supabase } = context;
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

type QuestionInput = {
  key: string;
  label: string;
  description: string | null;
  scale_min: number;
  scale_max: number;
  weight: number;
  invert: boolean;
  sort_order: number;
  question_type: WellnessQuestionType;
};

function toDbFields(input: QuestionInput) {
  return {
    key: input.key,
    label: input.label,
    description: input.description,
    scale_min: input.scale_min,
    scale_max: input.scale_max,
    weight: input.weight,
    invert: input.invert,
    sort_order: input.sort_order,
    config: { question_type: input.question_type },
  };
}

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

export type WellnessAnswerInput = {
  question_id: string;
  question_key: string;
  value: number;
  note?: string | null;
};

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

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function resolveMyPlayerId(supabase: any, userId: string): Promise<string> {
  const { data, error } = await supabase
    .from("players")
    .select("id")
    .eq("profile_id", userId)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("No player profile linked to your account");
  return data.id as string;
}

async function computeScore(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  answers: WellnessAnswerInput[],
): Promise<{ score: number | null; thresholds: { green: number; amber: number } }> {
  const [{ data: qs, error: qErr }, { data: settingRow }] = await Promise.all([
    supabase.from("wellness_questions").select("*").eq("is_active", true),
    supabase.from("site_settings").select("value").eq("key", "wellness_scoring").maybeSingle(),
  ]);
  if (qErr) throw new Error(qErr.message);
  const cfg = (settingRow?.value ?? {}) as {
    thresholds?: { green?: number; amber?: number };
  };
  const thresholds = {
    green: Number(cfg.thresholds?.green ?? 75),
    amber: Number(cfg.thresholds?.amber ?? 50),
  };

  const byId = new Map<string, ReturnType<typeof normalizeQuestion>>();
  for (const row of (qs ?? []) as unknown[]) {
    const q = normalizeQuestion(row);
    byId.set(q.id, q);
  }

  let totalWeight = 0;
  let weighted = 0;
  for (const a of answers) {
    const q = byId.get(a.question_id);
    if (!q || q.question_type !== "scale") continue;
    const range = q.scale_max - q.scale_min || 1;
    let n = (a.value - q.scale_min) / range;
    if (q.invert) n = 1 - n;
    n = Math.max(0, Math.min(1, n));
    weighted += n * q.weight * 100;
    totalWeight += q.weight;
  }
  const score = totalWeight > 0 ? Math.round((weighted / totalWeight) * 100) / 100 : null;
  return { score, thresholds };
}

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

    // Reject duplicate submission for today
    const { data: existing } = await supabase
      .from("wellness_submissions")
      .select("id")
      .eq("player_id", playerId)
      .eq("submission_date", today)
      .maybeSingle();
    if (existing) throw new Error("You already submitted wellness for today");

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

    // Availability integration
    let availability_state: "unavailable" | "modified_training" | null = null;
    if (score !== null) {
      if (score < thresholds.amber) availability_state = "unavailable";
      else if (score < thresholds.green) availability_state = "modified_training";
    }
    if (availability_state) {
      // Skip if currently injured/suspended (stronger states take precedence)
      const { data: current } = await supabase.rpc("get_current_availability", {
        _player_id: playerId,
      });
      const cur = current as string | null;
      if (cur !== "injured" && cur !== "suspended" && cur !== "unavailable") {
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

export type WellnessHistoryRow = {
  id: string;
  player_id: string;
  submission_date: string;
  submitted_at: string;
  score: number | null;
  notes: string | null;
};

export const getMyWellnessHistory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { limit?: number; fromDate?: string; toDate?: string } | undefined) =>
    input ?? {},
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
    return (rows ?? []) as WellnessHistoryRow[];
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
    return (rows ?? []) as WellnessHistoryRow[];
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

    const [playersRes, subsRes, settingRes] = await Promise.all([
      supabase
        .from("players")
        .select("id,full_name,first_name,last_name,jersey_number,primary_position")
        .is("deleted_at", null)
        .order("last_name"),
      supabase
        .from("wellness_submissions")
        .select("id,player_id,score")
        .eq("submission_date", date),
      supabase.from("site_settings").select("value").eq("key", "wellness_scoring").maybeSingle(),
    ]);
    if (playersRes.error) throw new Error(playersRes.error.message);
    if (subsRes.error) throw new Error(subsRes.error.message);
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
        return {
          player_id: p.id,
          full_name: p.full_name || `${p.first_name} ${p.last_name}`.trim(),
          jersey_number: p.jersey_number,
          primary_position: p.primary_position,
          submitted: !!sub,
          score: sub?.score ?? null,
          submission_id: sub?.id ?? null,
          band,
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
