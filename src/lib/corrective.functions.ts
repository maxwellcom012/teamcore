import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission, requirePermission } from "@/lib/require-permission";
import { severityToLevel, synonymsFor } from "@/lib/corrective.recommendations";

/* -------------------- Types -------------------- */

export type CorrectiveExercise = {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  body_area: string | null;
  video_url: string | null;
  media: Array<{ url: string; type?: string; label?: string; signed_url?: string }>;
  default_sets: number | null;
  default_reps: number | null;
  default_duration_seconds: number | null;
  tags: string[];
  is_active: boolean;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
};

export type CorrectiveProgram = {
  id: string;
  name: string;
  description: string | null;
  level: "beginner" | "intermediate" | "advanced";
  total_weeks: number;
  is_active: boolean;
  is_template: boolean;
  tags: string[];
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
};

export type CorrectiveProgramExercise = {
  id: string;
  program_id: string;
  exercise_id: string;
  exercise_name: string;
  body_area: string | null;
  week: number;
  day: number;
  sort_order: number;
  sets: number | null;
  reps: number | null;
  duration_seconds: number | null;
  notes: string | null;
};

export type CorrectiveAssignmentStatus = "pending" | "in_progress" | "completed" | "cancelled";
export type CorrectiveProgressStatus = "pending" | "in_progress" | "completed";

export type CorrectiveAssignmentListItem = {
  id: string;
  program_id: string;
  program_name: string;
  player_id: string;
  player_name: string;
  jersey_number: number | null;
  injury_id: string | null;
  start_date: string;
  end_date: string | null;
  status: CorrectiveAssignmentStatus;
  completion_pct: number;
  is_overdue: boolean;
};

export type CorrectiveAssignmentDetail = CorrectiveAssignmentListItem & {
  notes: string | null;
  assigned_by: string | null;
  program: CorrectiveProgram & { exercises: CorrectiveProgramExercise[] };
  progress: Array<{
    id: string;
    program_exercise_id: string;
    exercise_id: string;
    exercise_name: string;
    week: number;
    day: number;
    sort_order: number;
    sets: number | null;
    reps: number | null;
    duration_seconds: number | null;
    status: CorrectiveProgressStatus;
    completed_at: string | null;
    notes: string | null;
    image_url: string | null;
    video_url: string | null;
  }>;
  linked_injury: {
    id: string;
    injury_type: string;
    body_area: string | null;
    severity: string;
    status: string;
    expected_return_date: string | null;
  } | null;
};

export type RecommendedProgram = {
  program_id: string;
  name: string;
  level: "beginner" | "intermediate" | "advanced";
  score: number;
  reasons: string[];
  historical_success_rate: number | null;
  historical_completions: number;
};

export type ComplianceRisk = {
  level: "low" | "moderate" | "high";
  score: number;
  factors: {
    completion_pct: number;
    adherence_pct: number;
    overdue_count: number;
    missed_sessions_7d: number;
  };
};

export type PlayerCorrectiveAnalytics = {
  active_count: number;
  completed_count: number;
  cancelled_count: number;
  overdue_count: number;
  overall_completion_pct: number;
  adherence_pct: number;
  missed_sessions_7d: number;
  compliance_risk: ComplianceRisk;
  weekly_trend: Array<{
    week: string;
    scheduled: number;
    completed: number;
    adherence_pct: number | null;
  }>;
  rehab_timeline: Array<{
    assignment_id: string;
    injury_id: string;
    injury_type: string;
    start_date: string;
    end_date: string | null;
    completion_pct: number;
    status: CorrectiveAssignmentStatus;
  }>;
  recent_assignments: CorrectiveAssignmentListItem[];
};

export type TeamCorrectiveDashboard = {
  from_date: string;
  to_date: string;
  totals: {
    total_assignments: number;
    active: number;
    completed: number;
    cancelled: number;
    overdue: number;
  };
  team_completion_rate: number | null;
  team_adherence_rate: number | null;
  overdue_rate: number | null;
  compliance_by_position: Array<{
    position: string;
    players: number;
    avg_completion_pct: number | null;
    avg_adherence_pct: number | null;
    overdue: number;
  }>;
  compliance_by_injury_type: Array<{
    injury_type: string;
    assignments: number;
    avg_completion_pct: number | null;
    completed: number;
    overdue: number;
  }>;
  weekly_trend: Array<{
    week: string;
    scheduled: number;
    completed: number;
    adherence_pct: number | null;
  }>;
  at_risk_players: Array<{
    player_id: string;
    player_name: string;
    jersey_number: number | null;
    active_assignments: number;
    overdue: number;
    avg_completion_pct: number;
    compliance_risk: ComplianceRisk;
  }>;
  top_non_adherent: Array<{
    player_id: string;
    player_name: string;
    jersey_number: number | null;
    adherence_pct: number;
    compliance_risk: ComplianceRisk;
  }>;
  active_assignments: Array<{
    assignment_id: string;
    player_id: string;
    player_name: string;
    jersey_number: number | null;
    program_id: string;
    program_name: string;
    status: CorrectiveAssignmentStatus;
    completion_pct: number;
    adherence_pct: number | null;
    compliance_risk: ComplianceRisk;
    start_date: string;
    end_date: string | null;
    days_overdue: number;
  }>;
  overdue_assignments: Array<{
    assignment_id: string;
    player_id: string;
    player_name: string;
    jersey_number: number | null;
    program_id: string;
    program_name: string;
    end_date: string;
    days_overdue: number;
    compliance_risk: ComplianceRisk;
  }>;
  recently_completed: Array<{
    assignment_id: string;
    player_id: string;
    player_name: string;
    jersey_number: number | null;
    program_id: string;
    program_name: string;
    completion_pct: number;
    completed_at: string;
  }>;
};

export type RtpReadiness = {
  overall: number;
  level: "not_ready" | "monitor" | "ready";
  components: {
    injury: number;
    wellness: number;
    load: number;
    corrective: number;
  };
  factors: {
    open_injury: {
      id: string;
      type: string;
      severity: string;
      status: string;
      expected_return_date: string | null;
      days_to_expected: number | null;
    } | null;
    wellness: { avg7: number | null; red_flag_days: number };
    load: {
      acwr: number | null;
      monotony: number | null;
      strain: number | null;
      in_safe_zone: boolean;
    };
    corrective: {
      completion_pct: number;
      adherence_pct: number;
      compliance_risk: ComplianceRisk["level"];
    };
  };
  notice: string;
};

/* -------------------- Helpers -------------------- */

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}
function isoDaysAgo(n: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}
function isoWeek(dateStr: string): string {
  const d = new Date(dateStr + "T00:00:00Z");
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = (t.getUTCDay() + 6) % 7;
  t.setUTCDate(t.getUTCDate() - dayNum + 3);
  const firstThursday = new Date(Date.UTC(t.getUTCFullYear(), 0, 4));
  const week =
    1 +
    Math.round(
      ((t.getTime() - firstThursday.getTime()) / 86400000 -
        3 +
        ((firstThursday.getUTCDay() + 6) % 7)) /
        7,
    );
  return `${t.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}
function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, v));
}
function pct(num: number, den: number): number {
  return den > 0 ? Math.round((num / den) * 10000) / 100 : 0;
}

export function computeComplianceRisk(inputs: {
  completion_pct: number;
  adherence_pct: number;
  overdue_count: number;
  missed_sessions_7d: number;
}): ComplianceRisk {
  const { completion_pct, adherence_pct, overdue_count, missed_sessions_7d } = inputs;
  const score =
    0.45 * (100 - clamp(completion_pct, 0, 100)) +
    0.35 * (100 - clamp(adherence_pct, 0, 100)) +
    0.15 * Math.min(overdue_count * 20, 100) +
    0.05 * Math.min(missed_sessions_7d * 15, 100);
  const rounded = Math.round(score);
  const level: ComplianceRisk["level"] = rounded < 30 ? "low" : rounded < 60 ? "moderate" : "high";
  return { level, score: rounded, factors: inputs };
}

/* -------------------- Exercise Library -------------------- */

export const listExercises = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (
      input:
        | { q?: string; category?: string; bodyArea?: string; includeArchived?: boolean }
        | undefined,
    ) => input ?? {},
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["corrective.view", "corrective.manage"]);
    let q = supabase.from("corrective_exercises").select("*").order("name", { ascending: true });
    if (!data.includeArchived) q = q.is("deleted_at", null);
    if (data.category) q = q.eq("category", data.category);
    if (data.bodyArea) q = q.eq("body_area", data.bodyArea);
    if (data.q) q = q.ilike("name", `%${data.q}%`);
    const { data: rows, error } = await q.limit(500);
    if (error) throw new Error(error.message);
    const list = (rows ?? []) as unknown as CorrectiveExercise[];

    // Enrich media entries with a signed URL (bucket is private).
    const paths = new Set<string>();
    for (const ex of list) {
      for (const m of ex.media ?? []) {
        if (m?.url && !/^https?:\/\//i.test(m.url)) paths.add(m.url);
      }
    }
    if (paths.size > 0) {
      const { data: signed } = await supabase.storage
        .from("corrective-media")
        .createSignedUrls(Array.from(paths), 60 * 60);
      const map = new Map<string, string>();
      (signed ?? []).forEach((s) => {
        if (s.path && s.signedUrl) map.set(s.path, s.signedUrl);
      });
      for (const ex of list) {
        ex.media = (ex.media ?? []).map((m) => ({
          ...m,
          signed_url: m.url && map.has(m.url) ? map.get(m.url)! : undefined,
        })) as CorrectiveExercise["media"];
      }
    }
    return list;
  });

type ExerciseInput = {
  name: string;
  description: string | null;
  category: string | null;
  body_area: string | null;
  video_url: string | null;
  media: Array<{ url: string; type?: string; label?: string }>;
  default_sets: number | null;
  default_reps: number | null;
  default_duration_seconds: number | null;
  tags: string[];
  is_active: boolean;
};

export const createExercise = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: ExerciseInput) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "corrective.manage");
    const { data: row, error } = await supabase
      .from("corrective_exercises")
      .insert({ ...data, created_by: userId, updated_by: userId })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { id: row.id as string };
  });

export const updateExercise = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: ExerciseInput & { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "corrective.manage");
    const { id, ...patch } = data;
    const { error } = await supabase
      .from("corrective_exercises")
      .update({ ...patch, updated_by: userId })
      .eq("id", id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const archiveExercise = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "corrective.manage");
    const { error } = await supabase
      .from("corrective_exercises")
      .update({ deleted_at: new Date().toISOString(), deleted_by: userId, updated_by: userId })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Permanent delete. Refuses when the exercise is still used by a program or assignment. */
export const deleteExercise = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "corrective.manage");

    const { count: inPrograms } = await supabase
      .from("corrective_program_exercises")
      .select("id", { count: "exact", head: true })
      .eq("exercise_id", data.id);
    const { count: inProgress } = await supabase
      .from("corrective_assignment_progress")
      .select("id", { count: "exact", head: true })
      .eq("exercise_id", data.id);
    if ((inPrograms ?? 0) > 0 || (inProgress ?? 0) > 0) {
      throw new Error(
        "This exercise is still used by a program or an assignment. Archive it instead.",
      );
    }

    const { error } = await supabase.from("corrective_exercises").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Permanent delete. Refuses when the program still has assignments. */
export const deleteProgram = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "corrective.manage");

    const { count } = await supabase
      .from("corrective_assignments")
      .select("id", { count: "exact", head: true })
      .eq("program_id", data.id);
    if ((count ?? 0) > 0) {
      throw new Error(
        "This program still has assignments. Delete those assignments first, or archive the program.",
      );
    }

    await supabase.from("corrective_program_exercises").delete().eq("program_id", data.id);
    const { error } = await supabase.from("corrective_programs").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const restoreExercise = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "corrective.manage");
    const { error } = await supabase
      .from("corrective_exercises")
      .update({ deleted_at: null, deleted_by: null, updated_by: userId })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/* -------------------- Programs -------------------- */

export const listPrograms = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (
      input:
        | { q?: string; level?: string; includeArchived?: boolean; excludeCustom?: boolean }
        | undefined,
    ) => input ?? {},
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["corrective.view", "corrective.manage"]);
    let q = supabase.from("corrective_programs").select("*").order("name", { ascending: true });
    if (!data.includeArchived) q = q.is("deleted_at", null);
    if (data.level && data.level !== "all")
      q = q.eq("level", data.level as "beginner" | "intermediate" | "advanced");
    if (data.q) q = q.ilike("name", `%${data.q}%`);
    const { data: rows, error } = await q.limit(500);
    if (error) throw new Error(error.message);
    let list = (rows ?? []) as unknown as CorrectiveProgram[];
    if (data.excludeCustom) {
      // Hide backing "custom" programs (unless the staff opted to save it).
      list = list.filter((p) => {
        const tags = (p.tags ?? []).map((t) => t.toLowerCase());
        return !(tags.includes("custom") && !tags.includes("saved"));
      });
    }
    return list;
  });

export const getProgram = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(
    async ({
      data,
      context,
    }): Promise<CorrectiveProgram & { exercises: CorrectiveProgramExercise[] }> => {
      const { supabase, userId } = context;
      await requireAnyPermission(supabase, userId, ["corrective.view", "corrective.manage"]);
      const [progRes, exRes] = await Promise.all([
        supabase.from("corrective_programs").select("*").eq("id", data.id).maybeSingle(),
        supabase
          .from("corrective_program_exercises")
          .select(
            "id,program_id,exercise_id,week,day,sort_order,sets,reps,duration_seconds,notes,exercise:corrective_exercises!inner(name,body_area)",
          )
          .eq("program_id", data.id)
          .order("week", { ascending: true })
          .order("day", { ascending: true })
          .order("sort_order", { ascending: true }),
      ]);
      if (progRes.error) throw new Error(progRes.error.message);
      if (exRes.error) throw new Error(exRes.error.message);
      if (!progRes.data) throw new Error("Program not found");
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const exercises: CorrectiveProgramExercise[] = ((exRes.data ?? []) as any[]).map((r) => ({
        id: r.id,
        program_id: r.program_id,
        exercise_id: r.exercise_id,
        exercise_name: r.exercise.name,
        body_area: r.exercise.body_area,
        week: r.week,
        day: r.day,
        sort_order: r.sort_order,
        sets: r.sets,
        reps: r.reps,
        duration_seconds: r.duration_seconds,
        notes: r.notes,
      }));
      return { ...(progRes.data as unknown as CorrectiveProgram), exercises };
    },
  );

type ProgramInput = {
  name: string;
  description: string | null;
  level: "beginner" | "intermediate" | "advanced";
  total_weeks: number;
  is_active: boolean;
};

export const createProgram = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: ProgramInput) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "corrective.manage");
    const payload = { ...data, created_by: userId, updated_by: userId };
    const { data: row, error } = await supabase
      .from("corrective_programs")
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .insert(payload as any)
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { id: row.id as string };
  });

export const updateProgram = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: ProgramInput & { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "corrective.manage");
    const { id, ...patch } = data;
    const payload = { ...patch, updated_by: userId };
    const { error } = await supabase
      .from("corrective_programs")
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .update(payload as any)
      .eq("id", id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const archiveProgram = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "corrective.manage");
    const { error } = await supabase
      .from("corrective_programs")
      .update({ deleted_at: new Date().toISOString(), deleted_by: userId, updated_by: userId })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const restoreProgram = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "corrective.manage");
    const { error } = await supabase
      .from("corrective_programs")
      .update({ deleted_at: null, deleted_by: null, updated_by: userId })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/* -------------------- Program Exercises -------------------- */

export const addProgramExercise = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      program_id: string;
      exercise_id: string;
      week: number;
      day: number;
      sort_order: number;
      sets: number | null;
      reps: number | null;
      duration_seconds: number | null;
      notes: string | null;
    }) => input,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "corrective.manage");
    const { error } = await supabase
      .from("corrective_program_exercises")
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .insert(data as any);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const removeProgramExercise = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "corrective.manage");
    const { error } = await supabase
      .from("corrective_program_exercises")
      .delete()
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/* -------------------- Assignments -------------------- */

async function seedProgressForAssignment(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  assignmentId: string,
  programId: string,
  userId: string,
) {
  const { data: pes, error } = await supabase
    .from("corrective_program_exercises")
    .select("id")
    .eq("program_id", programId);
  if (error) throw new Error(error.message);
  const rows = ((pes ?? []) as Array<{ id: string }>).map((pe) => ({
    assignment_id: assignmentId,
    program_exercise_id: pe.id,
    status: "pending" as const,
    updated_by: userId,
  }));
  if (rows.length > 0) {
    const { error: pErr } = await supabase.from("corrective_assignment_progress").insert(rows);
    if (pErr) throw new Error(pErr.message);
  }
}

export const listAssignments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (
      input:
        | {
            status?: string;
            playerId?: string;
            injuryId?: string;
            fromDate?: string;
            toDate?: string;
          }
        | undefined,
    ) => input ?? {},
  )
  .handler(async ({ data, context }): Promise<CorrectiveAssignmentListItem[]> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["corrective.view", "corrective.manage"]);
    let q = supabase
      .from("corrective_assignments")
      .select(
        "id,program_id,player_id,injury_id,start_date,end_date,status,completion_pct,program:corrective_programs!inner(name),player:players!inner(full_name,first_name,last_name,jersey_number)",
      )
      .is("deleted_at", null)
      .order("start_date", { ascending: false });
    if (data.status && data.status !== "all")
      q = q.eq("status", data.status as CorrectiveAssignmentStatus);
    if (data.playerId) q = q.eq("player_id", data.playerId);
    if (data.injuryId) q = q.eq("injury_id", data.injuryId);
    if (data.fromDate) q = q.gte("start_date", data.fromDate);
    if (data.toDate) q = q.lte("start_date", data.toDate);
    const { data: rows, error } = await q.limit(500);
    if (error) throw new Error(error.message);
    const today = todayIso();
    return (
      (rows ?? []) as unknown as Array<{
        id: string;
        program_id: string;
        player_id: string;
        injury_id: string | null;
        start_date: string;
        end_date: string | null;
        status: CorrectiveAssignmentStatus;
        completion_pct: number | string;
        program: { name: string };
        player: {
          full_name: string | null;
          first_name: string;
          last_name: string;
          jersey_number: number | null;
        };
      }>
    ).map((r) => ({
      id: r.id,
      program_id: r.program_id,
      program_name: r.program.name,
      player_id: r.player_id,
      player_name: r.player.full_name || `${r.player.first_name} ${r.player.last_name}`.trim(),
      jersey_number: r.player.jersey_number,
      injury_id: r.injury_id,
      start_date: r.start_date,
      end_date: r.end_date,
      status: r.status,
      completion_pct: Number(r.completion_pct ?? 0),
      is_overdue:
        !!r.end_date &&
        r.end_date < today &&
        (r.status === "pending" || r.status === "in_progress"),
    }));
  });

export const getAssignment = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }): Promise<CorrectiveAssignmentDetail> => {
    const { supabase } = context;
    // RLS handles view scope (staff OR own player).
    const [aRes, pRes, injRes] = await Promise.all([
      supabase
        .from("corrective_assignments")
        .select(
          "id,program_id,player_id,injury_id,start_date,end_date,status,completion_pct,notes,assigned_by,program:corrective_programs!inner(*),player:players!inner(full_name,first_name,last_name,jersey_number)",
        )
        .eq("id", data.id)
        .maybeSingle(),
      supabase
        .from("corrective_assignment_progress")
        .select(
          "id,program_exercise_id,status,completed_at,notes,program_exercise:corrective_program_exercises!inner(exercise_id,week,day,sort_order,sets,reps,duration_seconds,exercise:corrective_exercises!inner(name,media,video_url))",
        )
        .eq("assignment_id", data.id),
      supabase
        .from("corrective_assignments")
        .select(
          "injury_id,injury:injuries(id,injury_type,body_area,severity,status,expected_return_date)",
        )
        .eq("id", data.id)
        .maybeSingle(),
    ]);
    if (aRes.error) throw new Error(aRes.error.message);
    if (pRes.error) throw new Error(pRes.error.message);
    if (injRes.error) throw new Error(injRes.error.message);
    if (!aRes.data) throw new Error("Assignment not found");

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const a = aRes.data as any;

    // Program exercises (for the program editor tab)
    const { data: pxRows, error: pxErr } = await supabase
      .from("corrective_program_exercises")
      .select(
        "id,program_id,exercise_id,week,day,sort_order,sets,reps,duration_seconds,notes,exercise:corrective_exercises!inner(name,body_area)",
      )
      .eq("program_id", a.program_id)
      .order("week", { ascending: true })
      .order("day", { ascending: true })
      .order("sort_order", { ascending: true });
    if (pxErr) throw new Error(pxErr.message);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const exercises: CorrectiveProgramExercise[] = ((pxRows ?? []) as any[]).map((r) => ({
      id: r.id,
      program_id: r.program_id,
      exercise_id: r.exercise_id,
      exercise_name: r.exercise.name,
      body_area: r.exercise.body_area,
      week: r.week,
      day: r.day,
      sort_order: r.sort_order,
      sets: r.sets,
      reps: r.reps,
      duration_seconds: r.duration_seconds,
      notes: r.notes,
    }));

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const progressRaw = ((pRes.data ?? []) as any[]).map((p) => {
      const media = (p.program_exercise.exercise.media ?? []) as Array<{
        url?: string;
        type?: string;
      }>;
      const firstImage = media.find((m) => (m?.type ?? "image") === "image" && m?.url);
      return {
        id: p.id as string,
        program_exercise_id: p.program_exercise_id as string,
        exercise_id: p.program_exercise.exercise_id as string,
        exercise_name: p.program_exercise.exercise.name as string,
        week: p.program_exercise.week as number,
        day: p.program_exercise.day as number,
        sort_order: p.program_exercise.sort_order as number,
        sets: p.program_exercise.sets as number | null,
        reps: p.program_exercise.reps as number | null,
        duration_seconds: p.program_exercise.duration_seconds as number | null,
        status: p.status as CorrectiveProgressStatus,
        completed_at: p.completed_at as string | null,
        notes: p.notes as string | null,
        image_path: (firstImage?.url as string | undefined) ?? null,
        video_url: (p.program_exercise.exercise.video_url as string | null) ?? null,
      };
    });

    // Sign private image paths (public URLs are passed through as-is).
    const imagePaths = Array.from(
      new Set(
        progressRaw
          .map((p) => p.image_path)
          .filter((u): u is string => !!u && !/^https?:\/\//i.test(u)),
      ),
    );
    const signedMap = new Map<string, string>();
    if (imagePaths.length > 0) {
      const { data: signed } = await supabase.storage
        .from("corrective-media")
        .createSignedUrls(imagePaths, 60 * 60);
      (signed ?? []).forEach((s) => {
        if (s.path && s.signedUrl) signedMap.set(s.path, s.signedUrl);
      });
    }

    const progress = progressRaw
      .map(({ image_path, ...rest }) => ({
        ...rest,
        image_url: image_path
          ? /^https?:\/\//i.test(image_path)
            ? image_path
            : (signedMap.get(image_path) ?? null)
          : null,
      }))
      .sort((x, y) =>
        x.week !== y.week
          ? x.week - y.week
          : x.day !== y.day
            ? x.day - y.day
            : x.sort_order - y.sort_order,
      );

    const today = todayIso();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const inj = (injRes.data as any)?.injury ?? null;

    return {
      id: a.id,
      program_id: a.program_id,
      program_name: a.program.name,
      player_id: a.player_id,
      player_name: a.player.full_name || `${a.player.first_name} ${a.player.last_name}`.trim(),
      jersey_number: a.player.jersey_number,
      injury_id: a.injury_id,
      start_date: a.start_date,
      end_date: a.end_date,
      status: a.status,
      completion_pct: Number(a.completion_pct ?? 0),
      notes: a.notes,
      assigned_by: a.assigned_by,
      program: { ...(a.program as CorrectiveProgram), exercises },
      progress,
      linked_injury: inj
        ? {
            id: inj.id,
            injury_type: inj.injury_type,
            body_area: inj.body_area,
            severity: inj.severity,
            status: inj.status,
            expected_return_date: inj.expected_return_date,
          }
        : null,
      is_overdue:
        !!a.end_date &&
        (a.end_date as string) < today &&
        (a.status === "pending" || a.status === "in_progress"),
    };
  });

export const checkExistingActiveAssignment = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { playerId: string; injuryId: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["corrective.view", "corrective.manage"]);
    const { data: rows, error } = await supabase
      .from("corrective_assignments")
      .select("id,program_id,program:corrective_programs!inner(name),start_date,end_date,status")
      .eq("player_id", data.playerId)
      .eq("injury_id", data.injuryId)
      .is("deleted_at", null)
      .in("status", ["pending", "in_progress"])
      .order("start_date", { ascending: false });
    if (error) throw new Error(error.message);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return ((rows ?? []) as any[]).map((r) => ({
      id: r.id as string,
      program_id: r.program_id as string,
      program_name: r.program.name as string,
      start_date: r.start_date as string,
      end_date: r.end_date as string | null,
      status: r.status as CorrectiveAssignmentStatus,
    }));
  });

type AssignmentInput = {
  program_id: string;
  player_ids: string[];
  start_date: string;
  end_date: string | null;
  injury_id: string | null;
  season_id: string | null;
  notes: string | null;
  confirm_duplicate?: boolean;
};

export const createAssignments = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: AssignmentInput) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "corrective.manage");
    if (!data.player_ids.length) throw new Error("Select at least one player");

    // Duplicate safety: for injury-linked assignments require explicit confirmation.
    if (data.injury_id && !data.confirm_duplicate) {
      const { data: existing, error: exErr } = await supabase
        .from("corrective_assignments")
        .select("player_id")
        .eq("injury_id", data.injury_id)
        .in("player_id", data.player_ids)
        .in("status", ["pending", "in_progress"])
        .is("deleted_at", null);
      if (exErr) throw new Error(exErr.message);
      if ((existing ?? []).length > 0) {
        const dupPlayerIds = Array.from(
          new Set(((existing ?? []) as Array<{ player_id: string }>).map((r) => r.player_id)),
        );
        const err = new Error(`duplicate_active_assignment:${dupPlayerIds.join(",")}`);
        throw err;
      }
    }

    const inserts = data.player_ids.map((pid) => ({
      program_id: data.program_id,
      player_id: pid,
      injury_id: data.injury_id,
      season_id: data.season_id,
      start_date: data.start_date,
      end_date: data.end_date,
      notes: data.notes,
      status: "pending" as const,
      completion_pct: 0,
      assigned_by: userId,
      updated_by: userId,
    }));
    const { data: created, error } = await supabase
      .from("corrective_assignments")
      .insert(inserts)
      .select("id,player_id");
    if (error) throw new Error(error.message);

    // Seed progress rows for each new assignment (parent recompute trigger will
    // update completion_pct as they move through the workflow).
    for (const row of (created ?? []) as Array<{ id: string; player_id: string }>) {
      await seedProgressForAssignment(supabase, row.id, data.program_id, userId);
    }

    // Notifications are held until the program's start date (EAT, UTC+3): a
    // future-dated assignment must not ping the player from creation day —
    // the reminders cron starts notifying on the start date itself.
    const todayEAT = new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
    const notifyNow = data.start_date <= todayEAT;

    // Fire assignment_created notifications (best-effort — do not break creation).
    const { data: prog } = await supabase
      .from("corrective_programs")
      .select("name")
      .eq("id", data.program_id)
      .maybeSingle();
    const { data: template } = await supabase
      .from("notification_templates")
      .select("id,title_template,message_template,default_channels")
      .eq("key", "corrective.assigned")
      .maybeSingle();
    if (notifyNow && template && (created ?? []).length > 0) {
      const { data: playerProfiles } = await supabase
        .from("players")
        .select("id,profile_id,first_name,full_name")
        .in("id", data.player_ids);
      for (const created_row of (created ?? []) as Array<{ id: string; player_id: string }>) {
        const p = (
          (playerProfiles ?? []) as Array<{
            id: string;
            profile_id: string;
            first_name: string;
            full_name: string | null;
          }>
        ).find((x) => x.id === created_row.player_id);
        if (!p) continue;
        const first = p.first_name || p.full_name?.split(/\s+/)[0] || "there";
        const programName = (prog as { name?: string } | null)?.name ?? "corrective program";
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const t = template as any;
        const title = String(t.title_template).replace("{{program_name}}", programName);
        const message = String(t.message_template)
          .replace("{{player_first_name}}", first)
          .replace("{{program_name}}", programName)
          .replace("{{start_date}}", data.start_date)
          .replace("{{end_date}}", data.end_date ?? "");
        await supabase.from("notifications").insert({
          recipient_user_id: p.profile_id,
          type: "corrective_assigned",
          template_id: t.id,
          title,
          message,
          channel: ((t.default_channels?.[0] as string) ?? "inapp") as "inapp",
          status: "sent",
          related_type: "corrective_assignment",
          related_id: created_row.id,
          module_key: "corrective",
          variables: {
            program_name: programName,
            start_date: data.start_date,
            end_date: data.end_date,
          },
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
        } as any);
      }
    }

    // Web-push to each assigned player (best-effort) — only from the start date.
    if (notifyNow) {
      try {
        const { notifyPlayer } = await import("@/lib/push-triggers.server");
        const programName = (prog as { name?: string } | null)?.name ?? "New corrective program";
        await Promise.all(
          ((created ?? []) as Array<{ id: string; player_id: string }>).map((row) =>
            notifyPlayer(row.player_id, {
              title: "New corrective program assigned",
              body: `${programName} — starts ${data.start_date}`,
              url: `/my-correctives/${row.id}`,
              tag: `corrective-assigned-${row.id}`,
              icon: "/icons/icon-192.png",
              badge: "/icons/icon-192.png",
            }),
          ),
        );
      } catch (err) {
        console.warn("[corrective] push notify failed", (err as Error).message);
      }
    }
    return { ids: ((created ?? []) as Array<{ id: string }>).map((r) => r.id) };
  });

export const updateAssignment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      id: string;
      start_date?: string;
      end_date?: string | null;
      notes?: string | null;
      status?: CorrectiveAssignmentStatus;
    }) => input,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "corrective.manage");
    const patch: Record<string, unknown> = { updated_by: userId };
    if (data.start_date !== undefined) patch.start_date = data.start_date;
    if (data.end_date !== undefined) patch.end_date = data.end_date;
    if (data.notes !== undefined) patch.notes = data.notes;
    if (data.status !== undefined) patch.status = data.status;

    const { error } = await supabase
      .from("corrective_assignments")
      .update(patch as any)
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const cancelAssignment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "corrective.manage");
    const { error } = await supabase
      .from("corrective_assignments")
      .update({ status: "cancelled", updated_by: userId })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const reopenAssignment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "corrective.manage");
    const { error } = await supabase
      .from("corrective_assignments")
      .update({ status: "in_progress", updated_by: userId })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/**
 * Permanently removes an assignment (not an archive) and notifies the player
 * that the assessment was removed. Progress rows cascade with the row.
 */
export const deleteAssignment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string; reason?: string | null }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "corrective.manage");

    const { data: row, error: readErr } = await supabase
      .from("corrective_assignments")
      .select("id,player_id,program_id,start_date")
      .eq("id", data.id)
      .maybeSingle();
    if (readErr) throw new Error(readErr.message);
    if (!row) throw new Error("Assignment not found");
    const a = row as { id: string; player_id: string; program_id: string | null };

    let programName = "corrective program";
    if (a.program_id) {
      const { data: prog } = await supabase
        .from("corrective_programs")
        .select("name")
        .eq("id", a.program_id)
        .maybeSingle();
      if ((prog as { name?: string } | null)?.name) programName = (prog as { name: string }).name;
    }

    const { data: player } = await supabase
      .from("players")
      .select("id,profile_id,first_name,full_name")
      .eq("id", a.player_id)
      .maybeSingle();
    const p = player as {
      profile_id: string | null;
      first_name: string | null;
      full_name: string | null;
    } | null;

    const { error: delErr } = await supabase
      .from("corrective_assignments")
      .delete()
      .eq("id", data.id);
    if (delErr) throw new Error(delErr.message);

    const reason = (data.reason ?? "").trim();
    const message = `Your corrective program "${programName}" was removed by the staff and is no longer assigned to you.${
      reason ? ` Reason: ${reason}` : ""
    }`;

    if (p?.profile_id) {
      await supabase.from("notifications").insert({
        recipient_user_id: p.profile_id,
        type: "custom",
        title: "Corrective program removed",
        message,
        channel: "inapp",
        status: "sent",
        related_type: "corrective_assignment",
        related_id: data.id,
        module_key: "corrective",
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any);
    }

    try {
      const { notifyPlayer, notifyPermission } = await import("@/lib/push-triggers.server");
      await notifyPlayer(a.player_id, {
        title: "Corrective program removed",
        body: message,
        url: "/my-correctives",
        tag: `corrective-removed-${data.id}`,
        icon: "/icons/icon-192.png",
        badge: "/icons/icon-192.png",
      });
      const who = (p?.full_name || p?.first_name || "A player") as string;
      await notifyPermission("corrective.manage", {
        title: "Corrective assignment deleted",
        body: `${programName} was removed for ${who}.`,
        url: "/corrective-programs/assignments",
        tag: `corrective-deleted-${data.id}`,
      });
    } catch (err) {
      console.warn("[corrective] delete notify failed", (err as Error).message);
    }

    return { ok: true };
  });

/* -------------------- Player workflow -------------------- */

async function getPlayerForUser(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  userId: string,
): Promise<{ id: string; first_name: string; full_name: string | null } | null> {
  const { data, error } = await supabase
    .from("players")
    .select("id,first_name,full_name")
    .eq("profile_id", userId)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as { id: string; first_name: string; full_name: string | null } | null;
}

export const getMyCorrectiveQueue = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<CorrectiveAssignmentListItem[]> => {
    const { supabase, userId } = context;
    const player = await getPlayerForUser(supabase, userId);
    if (!player) return [];
    const { data: rows, error } = await supabase
      .from("corrective_assignments")
      .select(
        "id,program_id,player_id,injury_id,start_date,end_date,status,completion_pct,program:corrective_programs!inner(name),player:players!inner(full_name,first_name,last_name,jersey_number)",
      )
      .eq("player_id", player.id)
      .is("deleted_at", null)
      .in("status", ["pending", "in_progress"])
      .order("start_date", { ascending: true });
    if (error) throw new Error(error.message);
    const today = todayIso();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return ((rows ?? []) as any[]).map((r) => ({
      id: r.id,
      program_id: r.program_id,
      program_name: r.program.name,
      player_id: r.player_id,
      player_name: r.player.full_name || `${r.player.first_name} ${r.player.last_name}`.trim(),
      jersey_number: r.player.jersey_number,
      injury_id: r.injury_id,
      start_date: r.start_date,
      end_date: r.end_date,
      status: r.status,
      completion_pct: Number(r.completion_pct ?? 0),
      is_overdue: !!r.end_date && r.end_date < today,
    }));
  });

export const getMyCorrectiveHistory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { limit?: number } | undefined) => input ?? {})
  .handler(async ({ data, context }): Promise<CorrectiveAssignmentListItem[]> => {
    const { supabase, userId } = context;
    const player = await getPlayerForUser(supabase, userId);
    if (!player) return [];
    const { data: rows, error } = await supabase
      .from("corrective_assignments")
      .select(
        "id,program_id,player_id,injury_id,start_date,end_date,status,completion_pct,program:corrective_programs!inner(name),player:players!inner(full_name,first_name,last_name,jersey_number)",
      )
      .eq("player_id", player.id)
      .is("deleted_at", null)
      .in("status", ["completed", "cancelled"])
      .order("start_date", { ascending: false })
      .limit(data.limit ?? 60);
    if (error) throw new Error(error.message);
    const today = todayIso();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return ((rows ?? []) as any[]).map((r) => ({
      id: r.id,
      program_id: r.program_id,
      program_name: r.program.name,
      player_id: r.player_id,
      player_name: r.player.full_name || `${r.player.first_name} ${r.player.last_name}`.trim(),
      jersey_number: r.player.jersey_number,
      injury_id: r.injury_id,
      start_date: r.start_date,
      end_date: r.end_date,
      status: r.status,
      completion_pct: Number(r.completion_pct ?? 0),
      is_overdue: !!r.end_date && r.end_date < today && r.status !== "completed",
    }));
  });

export const markProgress = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: { progress_id: string; status: CorrectiveProgressStatus; notes?: string | null }) =>
      input,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const patch: Record<string, unknown> = { status: data.status, updated_by: userId };
    if (data.notes !== undefined) patch.notes = data.notes;
    if (data.status === "completed") patch.completed_at = new Date().toISOString();
    else patch.completed_at = null;

    const { data: updated, error } = await supabase
      .from("corrective_assignment_progress")
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .update(patch as any)
      .eq("id", data.progress_id)
      .select("assignment_id")
      .maybeSingle();
    if (error) throw new Error(error.message);

    // Fire completion notification if the parent assignment just completed.
    if (updated?.assignment_id) {
      const { data: parent } = await supabase
        .from("corrective_assignments")
        .select(
          "id,player_id,status,program_id,assigned_by,program:corrective_programs!inner(name),player:players!inner(profile_id,first_name,full_name)",
        )
        .eq("id", updated.assignment_id)
        .maybeSingle();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const p = parent as any;
      if (p && p.status === "completed") {
        const { data: template } = await supabase
          .from("notification_templates")
          .select("id,title_template,message_template,default_channels")
          .eq("key", "corrective.completed")
          .maybeSingle();
        if (template && p.assigned_by) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const t = template as any;
          const programName = p.program?.name ?? "corrective program";
          const playerName = p.player?.full_name || p.player?.first_name || "Player";
          const completedDate = todayIso();
          const title = String(t.title_template).replace("{{program_name}}", programName);
          const message = String(t.message_template)
            .replace("{{player_full_name}}", playerName)
            .replace("{{program_name}}", programName)
            .replace("{{completed_date}}", completedDate);
          await supabase.from("notifications").insert({
            recipient_user_id: p.assigned_by,
            type: "corrective_reminder",
            template_id: t.id,
            title,
            message,
            channel: ((t.default_channels?.[0] as string) ?? "inapp") as "inapp",
            status: "sent",
            related_type: "corrective_assignment",
            related_id: p.id,
            module_key: "corrective",
            variables: {
              program_name: programName,
              player_full_name: playerName,
              completed_date: completedDate,
            },
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
          } as any);
        }

        // Web-push to staff (assigned_by + everyone with corrective.manage).
        try {
          const { notifyUserIds, usersWithPermission } = await import("@/lib/push-triggers.server");
          const managerIds = await usersWithPermission("corrective.manage");
          const targets = Array.from(new Set([p.assigned_by, ...managerIds].filter(Boolean)));
          const programName = p.program?.name ?? "corrective program";
          const playerName = p.player?.full_name || p.player?.first_name || "A player";
          await notifyUserIds(targets, {
            title: "Corrective program completed",
            body: `${playerName} finished ${programName}.`,
            url: `/corrective-programs/assignments/${p.id}`,
            tag: `corrective-completed-${p.id}`,
            icon: "/icons/icon-192.png",
            badge: "/icons/icon-192.png",
          });
        } catch (err) {
          console.warn("[corrective] completion push failed", (err as Error).message);
        }
      }
    }
    return { ok: true };
  });

/* -------------------- Recommendations -------------------- */

export const getRecommendedPrograms = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { injuryId: string }) => input)
  .handler(async ({ data, context }): Promise<RecommendedProgram[]> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["corrective.view", "corrective.manage"]);

    const { data: inj, error: iErr } = await supabase
      .from("injuries")
      .select("id,player_id,injury_type,body_area,severity")
      .eq("id", data.injuryId)
      .maybeSingle();
    if (iErr) throw new Error(iErr.message);
    if (!inj) return [];
    const injury = inj as {
      id: string;
      player_id: string;
      injury_type: string;
      body_area: string | null;
      severity: string;
    };

    const injuryTerms = new Set<string>([
      ...synonymsFor(injury.injury_type),
      ...synonymsFor(injury.body_area),
    ]);
    const preferredLevel = severityToLevel(injury.severity);

    // Fetch active programs with exercises (single round-trip).
    const { data: programs, error: pErr } = await supabase
      .from("corrective_programs")
      .select(
        "id,name,level,program_exercises:corrective_program_exercises(exercise:corrective_exercises(name,body_area,tags))",
      )
      .eq("is_active", true)
      .is("deleted_at", null);
    if (pErr) throw new Error(pErr.message);

    // Historical success signal: past assignments (same body_area) grouped by program.
    const { data: history } = await supabase
      .from("corrective_assignments")
      .select("program_id,status,injury:injuries!inner(body_area,injury_type)")
      .is("deleted_at", null)
      .in("status", ["completed", "cancelled", "in_progress"])
      .not("injury_id", "is", null);

    const historyByProgram = new Map<string, { total: number; completed: number }>();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    for (const h of (history ?? []) as any[]) {
      const bodyMatch =
        (h.injury?.body_area && injury.body_area && h.injury.body_area === injury.body_area) ||
        (h.injury?.injury_type &&
          injury.injury_type &&
          h.injury.injury_type === injury.injury_type);
      if (!bodyMatch) continue;
      const cur = historyByProgram.get(h.program_id) ?? { total: 0, completed: 0 };
      cur.total += 1;
      if (h.status === "completed") cur.completed += 1;
      historyByProgram.set(h.program_id, cur);
    }

    // Recent assignments for this player (30d) — used to demote recently assigned programs.
    const { data: recentSelf } = await supabase
      .from("corrective_assignments")
      .select("program_id,start_date")
      .eq("player_id", injury.player_id)
      .gte("start_date", isoDaysAgo(30));
    const recentSelfPrograms = new Set(
      ((recentSelf ?? []) as Array<{ program_id: string }>).map((r) => r.program_id),
    );

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const scored: RecommendedProgram[] = ((programs ?? []) as any[]).map((p) => {
      let score = 0;
      const reasons: string[] = [];

      // Body-area exact match on any exercise
      const bodyMatch =
        injury.body_area &&
        (p.program_exercises ?? []).some(
          (pe: { exercise: { body_area: string | null } }) =>
            pe.exercise?.body_area && pe.exercise.body_area === injury.body_area,
        );
      if (bodyMatch) {
        score += 3;
        reasons.push(`Targets ${injury.body_area}`);
      }

      // Injury-term tag match
      let tagHits = 0;
      for (const pe of (p.program_exercises ?? []) as Array<{
        exercise: { tags: string[] | null; name: string };
      }>) {
        const tags = (pe.exercise?.tags ?? []).map((t) => t.toLowerCase());
        const hits = tags.filter((t) => injuryTerms.has(t)).length;
        tagHits += hits;
      }
      if (tagHits > 0) {
        score += Math.min(2, tagHits);
        reasons.push(`${tagHits} matching exercise tag${tagHits === 1 ? "" : "s"}`);
      }

      // Severity → level appropriateness
      if (p.level === preferredLevel) {
        score += 1;
        reasons.push(`Level fits severity (${preferredLevel})`);
      }

      // Historical success rate for similar injuries
      const hist = historyByProgram.get(p.id);
      let historical_success_rate: number | null = null;
      let historical_completions = 0;
      if (hist && hist.total > 0) {
        historical_success_rate = Math.round((hist.completed / hist.total) * 100);
        historical_completions = hist.completed;
        if (historical_success_rate >= 70) {
          score += 2;
          reasons.push(`${historical_success_rate}% historical completion rate`);
        } else if (historical_success_rate >= 50) {
          score += 1;
          reasons.push(`${historical_success_rate}% historical completion rate`);
        }
      }

      // Recent self demotion
      if (recentSelfPrograms.has(p.id)) {
        score -= 1;
        reasons.push("Recently assigned to this player");
      }

      return {
        program_id: p.id as string,
        name: p.name as string,
        level: p.level as "beginner" | "intermediate" | "advanced",
        score,
        reasons,
        historical_success_rate,
        historical_completions,
      };
    });

    return scored
      .filter((r) => r.score > 0)
      .sort(
        (a, b) =>
          b.score - a.score || (b.historical_success_rate ?? 0) - (a.historical_success_rate ?? 0),
      )
      .slice(0, 5);
  });

export type RecommendedExercise = {
  exercise_id: string;
  name: string;
  category: string | null;
  body_area: string | null;
  tags: string[];
  score: number;
  reasons: string[];
  phase_match: boolean;
};

export const getRecommendedExercises = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { injuryId: string; phase?: "early" | "mid" | "late" | null }) => input)
  .handler(async ({ data, context }): Promise<RecommendedExercise[]> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["corrective.view", "corrective.manage"]);

    const { data: inj, error: iErr } = await supabase
      .from("injuries")
      .select("id,injury_type,body_area,severity")
      .eq("id", data.injuryId)
      .maybeSingle();
    if (iErr) throw new Error(iErr.message);
    if (!inj) return [];
    const injury = inj as { injury_type: string; body_area: string | null; severity: string };

    const terms = new Set<string>([
      ...synonymsFor(injury.injury_type),
      ...synonymsFor(injury.body_area),
    ]);
    const phase = data.phase ?? null;

    const { data: exs, error: eErr } = await supabase
      .from("corrective_exercises")
      .select("id,name,category,body_area,tags,description")
      .is("deleted_at", null)
      .eq("is_active", true)
      .limit(500);
    if (eErr) throw new Error(eErr.message);

    const bodyLc = (injury.body_area ?? "").toLowerCase();
    const typeLc = (injury.injury_type ?? "").toLowerCase();

    const scored: RecommendedExercise[] = (
      (exs ?? []) as Array<{
        id: string;
        name: string;
        category: string | null;
        body_area: string | null;
        tags: string[] | null;
        description: string | null;
      }>
    ).map((e) => {
      const tags = (e.tags ?? []).map((t) => t.toLowerCase());
      const reasons: string[] = [];
      let score = 0;

      if (e.body_area && bodyLc && e.body_area.toLowerCase() === bodyLc) {
        score += 4;
        reasons.push(`Targets ${e.body_area}`);
      } else if (e.body_area && bodyLc && e.body_area.toLowerCase().includes(bodyLc)) {
        score += 2;
        reasons.push(`Related to ${e.body_area}`);
      }

      const haystack = `${e.name} ${e.description ?? ""} ${tags.join(" ")}`.toLowerCase();
      let termHits = 0;
      for (const t of terms) {
        if (!t) continue;
        if (haystack.includes(t)) termHits += 1;
      }
      if (termHits > 0) {
        score += Math.min(3, termHits);
        reasons.push(`${termHits} injury-term match${termHits === 1 ? "" : "es"}`);
      }

      if (typeLc && haystack.includes(typeLc)) {
        score += 1;
      }

      const phase_match = !!phase && tags.includes(phase);
      if (phase_match) {
        score += 5;
        reasons.push(`Matches rehab phase: ${phase}`);
      }

      return {
        exercise_id: e.id,
        name: e.name,
        category: e.category,
        body_area: e.body_area,
        tags: e.tags ?? [],
        score,
        reasons,
        phase_match,
      };
    });

    return scored
      .filter((r) => r.score > 0)
      .sort((a, b) => (b.phase_match ? 1 : 0) - (a.phase_match ? 1 : 0) || b.score - a.score)
      .slice(0, 20);
  });

/* -------------------- Custom Assignment (direct exercise selection) -------------------- */

type CustomAssignmentInput = {
  player_ids: string[];
  exercises: Array<{ exercise_id: string; day?: number | null }>;
  start_date: string;
  end_date: string | null;
  injury_id: string | null;
  season_id: string | null;
  notes: string | null;
  save_as_program?: boolean;
  program_name?: string | null;
  confirm_duplicate?: boolean;
};

export const createCustomAssignment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: CustomAssignmentInput) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "corrective.manage");
    if (!data.player_ids.length) throw new Error("Select at least one player");
    if (!data.exercises.length) throw new Error("Select at least one exercise");

    // Duplicate safety when linked to an injury.
    if (data.injury_id && !data.confirm_duplicate) {
      const { data: existing, error: exErr } = await supabase
        .from("corrective_assignments")
        .select("player_id")
        .eq("injury_id", data.injury_id)
        .in("player_id", data.player_ids)
        .in("status", ["pending", "in_progress"])
        .is("deleted_at", null);
      if (exErr) throw new Error(exErr.message);
      if ((existing ?? []).length > 0) {
        const dupPlayerIds = Array.from(
          new Set(((existing ?? []) as Array<{ player_id: string }>).map((r) => r.player_id)),
        );
        throw new Error(`duplicate_active_assignment:${dupPlayerIds.join(",")}`);
      }
    }

    // Load exercise defaults for the selected ids.
    const exIds = data.exercises.map((e) => e.exercise_id);
    const { data: exRows, error: exErr } = await supabase
      .from("corrective_exercises")
      .select("id,default_sets,default_reps,default_duration_seconds")
      .in("id", exIds);
    if (exErr) throw new Error(exErr.message);
    const defaults = new Map<
      string,
      { sets: number | null; reps: number | null; duration: number | null }
    >();
    for (const r of (exRows ?? []) as Array<{
      id: string;
      default_sets: number | null;
      default_reps: number | null;
      default_duration_seconds: number | null;
    }>) {
      defaults.set(r.id, {
        sets: r.default_sets,
        reps: r.default_reps,
        duration: r.default_duration_seconds,
      });
    }

    // Compute total_weeks from max requested day (default 1).
    const maxDay = data.exercises.reduce((m, e) => Math.max(m, Math.max(1, e.day ?? 1)), 1);
    const totalWeeks = Math.max(1, Math.ceil(maxDay / 7));

    const saved = !!data.save_as_program;
    const stamp = new Date().toISOString().slice(0, 10);
    const programName =
      (data.program_name?.trim() || null) ??
      (saved ? `Custom program ${stamp}` : `Custom · ${stamp}`);
    const tags = saved ? ["custom", "saved"] : ["custom"];

    // Create backing program.
    const { data: progRow, error: progErr } = await supabase
      .from("corrective_programs")
      .insert({
        name: programName,
        description: data.notes ?? null,
        level: "beginner",
        total_weeks: totalWeeks,
        is_template: false,
        is_active: saved,
        tags,
        created_by: userId,
        updated_by: userId,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any)
      .select("id")
      .single();
    if (progErr) throw new Error(progErr.message);
    const programId = progRow.id as string;

    // Insert program exercises with per-item day scheduling.
    const peInserts = data.exercises.map((e, idx) => {
      const requestedDay = Math.max(1, e.day ?? 1);
      const week = Math.ceil(requestedDay / 7);
      const day = ((requestedDay - 1) % 7) + 1;
      const def = defaults.get(e.exercise_id);
      return {
        program_id: programId,
        exercise_id: e.exercise_id,
        week,
        day,
        sort_order: idx,
        sets: def?.sets ?? null,
        reps: def?.reps ?? null,
        duration_seconds: def?.duration ?? null,
        notes: null,
      };
    });
    const { error: peErr } = await supabase
      .from("corrective_program_exercises")
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .insert(peInserts as any);
    if (peErr) throw new Error(peErr.message);

    // Insert one assignment per player.
    const inserts = data.player_ids.map((pid) => ({
      program_id: programId,
      player_id: pid,
      injury_id: data.injury_id,
      season_id: data.season_id,
      start_date: data.start_date,
      end_date: data.end_date,
      notes: data.notes,
      status: "pending" as const,
      completion_pct: 0,
      assigned_by: userId,
      updated_by: userId,
    }));
    const { data: created, error: aErr } = await supabase
      .from("corrective_assignments")
      .insert(inserts)
      .select("id,player_id");
    if (aErr) throw new Error(aErr.message);

    for (const row of (created ?? []) as Array<{ id: string; player_id: string }>) {
      await seedProgressForAssignment(supabase, row.id, programId, userId);
    }

    // Notifications are held until the program's start date (EAT, UTC+3) —
    // see createAssignments.
    const todayEAT = new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
    const notifyNow = data.start_date <= todayEAT;

    // Best-effort assignment notifications (mirrors createAssignments).
    const { data: template } = await supabase
      .from("notification_templates")
      .select("id,title_template,message_template,default_channels")
      .eq("key", "corrective.assigned")
      .maybeSingle();
    if (notifyNow && template && (created ?? []).length > 0) {
      const { data: playerProfiles } = await supabase
        .from("players")
        .select("id,profile_id,first_name,full_name")
        .in("id", data.player_ids);
      for (const created_row of (created ?? []) as Array<{ id: string; player_id: string }>) {
        const p = (
          (playerProfiles ?? []) as Array<{
            id: string;
            profile_id: string;
            first_name: string;
            full_name: string | null;
          }>
        ).find((x) => x.id === created_row.player_id);
        if (!p) continue;
        const first = p.first_name || p.full_name?.split(/\s+/)[0] || "there";
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const t = template as any;
        const title = String(t.title_template).replace("{{program_name}}", programName);
        const message = String(t.message_template)
          .replace("{{player_first_name}}", first)
          .replace("{{program_name}}", programName)
          .replace("{{start_date}}", data.start_date)
          .replace("{{end_date}}", data.end_date ?? "");
        await supabase.from("notifications").insert({
          recipient_user_id: p.profile_id,
          type: "corrective_assigned",
          template_id: t.id,
          title,
          message,
          channel: ((t.default_channels?.[0] as string) ?? "inapp") as "inapp",
          status: "sent",
          related_type: "corrective_assignment",
          related_id: created_row.id,
          module_key: "corrective",
          variables: {
            program_name: programName,
            start_date: data.start_date,
            end_date: data.end_date,
          },
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
        } as any);
      }
    }

    // Web-push to each assigned player (best-effort) — only from the start date.
    if (notifyNow) {
      try {
        const { notifyPlayer } = await import("@/lib/push-triggers.server");
        await Promise.all(
          ((created ?? []) as Array<{ id: string; player_id: string }>).map((row) =>
            notifyPlayer(row.player_id, {
              title: "New corrective program assigned",
              body: `${programName} — starts ${data.start_date}`,
              url: `/my-correctives/${row.id}`,
              tag: `corrective-assigned-${row.id}`,
              icon: "/icons/icon-192.png",
              badge: "/icons/icon-192.png",
            }),
          ),
        );
      } catch (err) {
        console.warn("[corrective] push notify failed", (err as Error).message);
      }
    }

    return {
      program_id: programId,
      assignment_ids: ((created ?? []) as Array<{ id: string }>).map((r) => r.id),
    };
  });

async function computeAssignmentAnalytics(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  playerId: string,
): Promise<{
  analytics: PlayerCorrectiveAnalytics;
  adherence_numerator: number;
  adherence_denominator: number;
}> {
  const today = todayIso();
  const from90 = isoDaysAgo(90);
  const seven = isoDaysAgo(7);

  const { data: assignments, error: aErr } = await supabase
    .from("corrective_assignments")
    .select(
      "id,program_id,player_id,injury_id,start_date,end_date,status,completion_pct,program:corrective_programs!inner(name),player:players!inner(full_name,first_name,last_name,jersey_number)",
    )
    .eq("player_id", playerId)
    .is("deleted_at", null)
    .gte("start_date", from90)
    .order("start_date", { ascending: false });
  if (aErr) throw new Error(aErr.message);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const asRows = (assignments ?? []) as any[];
  const asIds = asRows.map((a) => a.id as string);

  // Progress rows for those assignments (single pass)
  const { data: progress, error: pErr } = asIds.length
    ? await supabase
        .from("corrective_assignment_progress")
        .select("assignment_id,status,completed_at,updated_at,created_at")
        .in("assignment_id", asIds)
    : { data: [], error: null };
  if (pErr) throw new Error(pErr.message);

  // Linked injuries for rehab timeline
  const injIds = Array.from(
    new Set(asRows.map((a) => a.injury_id as string | null).filter((v): v is string => !!v)),
  );
  const { data: injuries } = injIds.length
    ? await supabase.from("injuries").select("id,injury_type").in("id", injIds)
    : { data: [] };
  const injMap = new Map<string, string>();
  for (const i of (injuries ?? []) as Array<{ id: string; injury_type: string }>) {
    injMap.set(i.id, i.injury_type);
  }

  let active = 0;
  let completed = 0;
  let cancelled = 0;
  let overdue = 0;
  let sumCompletion = 0;
  let missed_sessions_7d = 0;

  const weekBuckets = new Map<string, { scheduled: number; completed: number }>();

  const rehab_timeline: PlayerCorrectiveAnalytics["rehab_timeline"] = [];
  for (const a of asRows) {
    if (a.status === "pending" || a.status === "in_progress") active += 1;
    else if (a.status === "completed") completed += 1;
    else if (a.status === "cancelled") cancelled += 1;
    if (
      a.end_date &&
      (a.end_date as string) < today &&
      (a.status === "pending" || a.status === "in_progress")
    ) {
      overdue += 1;
    }
    sumCompletion += Number(a.completion_pct ?? 0);
    if (a.injury_id) {
      rehab_timeline.push({
        assignment_id: a.id,
        injury_id: a.injury_id,
        injury_type: injMap.get(a.injury_id) ?? "—",
        start_date: a.start_date,
        end_date: a.end_date,
        completion_pct: Number(a.completion_pct ?? 0),
        status: a.status,
      });
    }
  }

  // Weekly adherence + missed sessions
  // "Scheduled" is approximated as progress rows whose assignment overlaps the week.
  const asStart = new Map<string, string>();
  const asEnd = new Map<string, string | null>();
  for (const a of asRows) {
    asStart.set(a.id, a.start_date);
    asEnd.set(a.id, a.end_date);
  }
  let adherence_numerator = 0;
  let adherence_denominator = 0;
  for (const p of (progress ?? []) as Array<{
    assignment_id: string;
    status: CorrectiveProgressStatus;
    completed_at: string | null;
    updated_at: string;
    created_at: string;
  }>) {
    const start = asStart.get(p.assignment_id);
    const end = asEnd.get(p.assignment_id) ?? today;
    if (!start) continue;
    // Bucket by the assignment start-week — good enough for a weekly trend.
    const week = isoWeek(start);
    const b = weekBuckets.get(week) ?? { scheduled: 0, completed: 0 };
    b.scheduled += 1;
    if (p.status === "completed") {
      b.completed += 1;
      // Adherence: completed within the window
      adherence_numerator += 1;
      adherence_denominator += 1;
    } else {
      // If the assignment window is over and still not completed → counts against adherence
      if ((end as string) < today) adherence_denominator += 1;
      // Missed in last 7 days if the assignment window is currently active/past
      const ref = (p.updated_at || p.created_at).slice(0, 10);
      if (ref >= seven && (end as string) <= today) missed_sessions_7d += 1;
    }
    weekBuckets.set(week, b);
  }
  const weekly_trend = Array.from(weekBuckets.entries())
    .map(([week, v]) => ({
      week,
      scheduled: v.scheduled,
      completed: v.completed,
      adherence_pct: v.scheduled > 0 ? Math.round((v.completed / v.scheduled) * 10000) / 100 : null,
    }))
    .sort((a, b) => a.week.localeCompare(b.week))
    .slice(-12);

  const overall_completion_pct =
    asRows.length > 0 ? Math.round((sumCompletion / asRows.length) * 100) / 100 : 0;
  const adherence_pct =
    adherence_denominator > 0 ? pct(adherence_numerator, adherence_denominator) : 100;
  const compliance_risk = computeComplianceRisk({
    completion_pct: overall_completion_pct,
    adherence_pct,
    overdue_count: overdue,
    missed_sessions_7d,
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recent_assignments: CorrectiveAssignmentListItem[] = asRows.slice(0, 10).map((r: any) => ({
    id: r.id,
    program_id: r.program_id,
    program_name: r.program.name,
    player_id: r.player_id,
    player_name: r.player.full_name || `${r.player.first_name} ${r.player.last_name}`.trim(),
    jersey_number: r.player.jersey_number,
    injury_id: r.injury_id,
    start_date: r.start_date,
    end_date: r.end_date,
    status: r.status,
    completion_pct: Number(r.completion_pct ?? 0),
    is_overdue:
      !!r.end_date &&
      (r.end_date as string) < today &&
      (r.status === "pending" || r.status === "in_progress"),
  }));

  return {
    adherence_numerator,
    adherence_denominator,
    analytics: {
      active_count: active,
      completed_count: completed,
      cancelled_count: cancelled,
      overdue_count: overdue,
      overall_completion_pct,
      adherence_pct,
      missed_sessions_7d,
      compliance_risk,
      weekly_trend,
      rehab_timeline: rehab_timeline
        .sort((a, b) => (a.start_date < b.start_date ? 1 : -1))
        .slice(0, 8),
      recent_assignments,
    },
  };
}

export const getPlayerCorrectiveAnalytics = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { playerId: string }) => input)
  .handler(async ({ data, context }): Promise<PlayerCorrectiveAnalytics> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, [
      "corrective.view",
      "corrective.manage",
      "players.view",
      "players.manage",
    ]);
    const { analytics } = await computeAssignmentAnalytics(supabase, data.playerId);
    return analytics;
  });

/* -------------------- Team Corrective Dashboard -------------------- */

export const getTeamCorrectiveDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { fromDate?: string; toDate?: string } | undefined) => input ?? {})
  .handler(async ({ data, context }): Promise<TeamCorrectiveDashboard> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["corrective.view", "corrective.manage"]);

    const toDate = data.toDate ?? todayIso();
    const fromDate = data.fromDate ?? isoDaysAgo(90);
    const today = todayIso();

    const [playersRes, assignmentsRes] = await Promise.all([
      supabase
        .from("players")
        .select("id,full_name,first_name,last_name,jersey_number,primary_position")
        .is("deleted_at", null),
      supabase
        .from("corrective_assignments")
        .select(
          "id,program_id,player_id,injury_id,start_date,end_date,status,completion_pct,updated_at,program:corrective_programs(name),injury:injuries(injury_type)",
        )
        .is("deleted_at", null)
        .gte("start_date", fromDate)
        .lte("start_date", toDate),
    ]);
    if (playersRes.error) throw new Error(playersRes.error.message);
    if (assignmentsRes.error) throw new Error(assignmentsRes.error.message);

    type Player = {
      id: string;
      full_name: string | null;
      first_name: string;
      last_name: string;
      jersey_number: number | null;
      primary_position: string | null;
    };
    const players = (playersRes.data ?? []) as Player[];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const assignments = (assignmentsRes.data ?? []) as any[];
    const playerMap = new Map<string, Player>();
    for (const p of players) playerMap.set(p.id, p);

    const assignmentIds = assignments.map((a) => a.id as string);
    const { data: progress } = assignmentIds.length
      ? await supabase
          .from("corrective_assignment_progress")
          .select("assignment_id,status,completed_at,updated_at,created_at")
          .in("assignment_id", assignmentIds)
      : { data: [] };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const progressRows = (progress ?? []) as any[];

    // Totals
    const totals = {
      total_assignments: assignments.length,
      active: 0,
      completed: 0,
      cancelled: 0,
      overdue: 0,
    };
    for (const a of assignments) {
      if (a.status === "pending" || a.status === "in_progress") totals.active += 1;
      else if (a.status === "completed") totals.completed += 1;
      else if (a.status === "cancelled") totals.cancelled += 1;
      if (
        a.end_date &&
        (a.end_date as string) < today &&
        (a.status === "pending" || a.status === "in_progress")
      ) {
        totals.overdue += 1;
      }
    }

    // Progress → per-assignment adherence
    const perAssignment = new Map<
      string,
      { scheduled: number; completed: number; missed_7d: number }
    >();
    const seven = isoDaysAgo(7);
    for (const p of progressRows) {
      const cur = perAssignment.get(p.assignment_id) ?? {
        scheduled: 0,
        completed: 0,
        missed_7d: 0,
      };
      cur.scheduled += 1;
      if (p.status === "completed") cur.completed += 1;
      else if ((p.updated_at ?? p.created_at ?? "").slice(0, 10) >= seven) cur.missed_7d += 1;
      perAssignment.set(p.assignment_id, cur);
    }

    // Weekly trend
    const weekBuckets = new Map<string, { scheduled: number; completed: number }>();
    for (const a of assignments) {
      const wk = isoWeek(a.start_date as string);
      const b = weekBuckets.get(wk) ?? { scheduled: 0, completed: 0 };
      const stats = perAssignment.get(a.id) ?? { scheduled: 0, completed: 0, missed_7d: 0 };
      b.scheduled += stats.scheduled;
      b.completed += stats.completed;
      weekBuckets.set(wk, b);
    }
    const weekly_trend = Array.from(weekBuckets.entries())
      .map(([week, v]) => ({
        week,
        scheduled: v.scheduled,
        completed: v.completed,
        adherence_pct: v.scheduled > 0 ? pct(v.completed, v.scheduled) : null,
      }))
      .sort((a, b) => a.week.localeCompare(b.week))
      .slice(-12);

    // Per-player rollup
    const perPlayer = new Map<
      string,
      {
        active: number;
        overdue: number;
        completion_sum: number;
        completion_count: number;
        adherence_num: number;
        adherence_den: number;
        missed_7d: number;
      }
    >();
    for (const a of assignments) {
      const pp = perPlayer.get(a.player_id) ?? {
        active: 0,
        overdue: 0,
        completion_sum: 0,
        completion_count: 0,
        adherence_num: 0,
        adherence_den: 0,
        missed_7d: 0,
      };
      if (a.status === "pending" || a.status === "in_progress") pp.active += 1;
      if (
        a.end_date &&
        (a.end_date as string) < today &&
        (a.status === "pending" || a.status === "in_progress")
      ) {
        pp.overdue += 1;
      }
      pp.completion_sum += Number(a.completion_pct ?? 0);
      pp.completion_count += 1;
      const stats = perAssignment.get(a.id) ?? { scheduled: 0, completed: 0, missed_7d: 0 };
      pp.adherence_num += stats.completed;
      pp.adherence_den += stats.scheduled;
      pp.missed_7d += stats.missed_7d;
      perPlayer.set(a.player_id, pp);
    }

    const at_risk_players: TeamCorrectiveDashboard["at_risk_players"] = [];
    const top_non_adherent: TeamCorrectiveDashboard["top_non_adherent"] = [];
    for (const [pid, s] of perPlayer.entries()) {
      const p = playerMap.get(pid);
      if (!p) continue;
      const avg_completion_pct =
        s.completion_count > 0
          ? Math.round((s.completion_sum / s.completion_count) * 100) / 100
          : 0;
      const adherence_pct = s.adherence_den > 0 ? pct(s.adherence_num, s.adherence_den) : 100;
      const risk = computeComplianceRisk({
        completion_pct: avg_completion_pct,
        adherence_pct,
        overdue_count: s.overdue,
        missed_sessions_7d: s.missed_7d,
      });
      const name = p.full_name || `${p.first_name} ${p.last_name}`.trim();
      if (risk.level === "high") {
        at_risk_players.push({
          player_id: pid,
          player_name: name,
          jersey_number: p.jersey_number,
          active_assignments: s.active,
          overdue: s.overdue,
          avg_completion_pct,
          compliance_risk: risk,
        });
      }
      top_non_adherent.push({
        player_id: pid,
        player_name: name,
        jersey_number: p.jersey_number,
        adherence_pct,
        compliance_risk: risk,
      });
    }
    top_non_adherent.sort((a, b) => a.adherence_pct - b.adherence_pct);

    // Position rollup
    const posMap = new Map<
      string,
      {
        players: Set<string>;
        completion_sum: number;
        completion_count: number;
        adherence_num: number;
        adherence_den: number;
        overdue: number;
      }
    >();
    for (const a of assignments) {
      const p = playerMap.get(a.player_id);
      const pos = p?.primary_position ?? "unassigned";
      const cur = posMap.get(pos) ?? {
        players: new Set<string>(),
        completion_sum: 0,
        completion_count: 0,
        adherence_num: 0,
        adherence_den: 0,
        overdue: 0,
      };
      cur.players.add(a.player_id);
      cur.completion_sum += Number(a.completion_pct ?? 0);
      cur.completion_count += 1;
      const st = perAssignment.get(a.id) ?? { scheduled: 0, completed: 0, missed_7d: 0 };
      cur.adherence_num += st.completed;
      cur.adherence_den += st.scheduled;
      if (
        a.end_date &&
        (a.end_date as string) < today &&
        (a.status === "pending" || a.status === "in_progress")
      ) {
        cur.overdue += 1;
      }
      posMap.set(pos, cur);
    }
    const compliance_by_position = Array.from(posMap.entries())
      .map(([position, v]) => ({
        position,
        players: v.players.size,
        avg_completion_pct:
          v.completion_count > 0
            ? Math.round((v.completion_sum / v.completion_count) * 100) / 100
            : null,
        avg_adherence_pct: v.adherence_den > 0 ? pct(v.adherence_num, v.adherence_den) : null,
        overdue: v.overdue,
      }))
      .sort((a, b) => a.position.localeCompare(b.position));

    // Injury-type rollup
    const injMap = new Map<
      string,
      { assignments: number; completion_sum: number; completed: number; overdue: number }
    >();
    for (const a of assignments) {
      const type = (a.injury?.injury_type as string | undefined) ?? "no injury link";
      const cur = injMap.get(type) ?? {
        assignments: 0,
        completion_sum: 0,
        completed: 0,
        overdue: 0,
      };
      cur.assignments += 1;
      cur.completion_sum += Number(a.completion_pct ?? 0);
      if (a.status === "completed") cur.completed += 1;
      if (
        a.end_date &&
        (a.end_date as string) < today &&
        (a.status === "pending" || a.status === "in_progress")
      ) {
        cur.overdue += 1;
      }
      injMap.set(type, cur);
    }
    const compliance_by_injury_type = Array.from(injMap.entries())
      .map(([injury_type, v]) => ({
        injury_type,
        assignments: v.assignments,
        avg_completion_pct:
          v.assignments > 0 ? Math.round((v.completion_sum / v.assignments) * 100) / 100 : null,
        completed: v.completed,
        overdue: v.overdue,
      }))
      .sort((a, b) => b.assignments - a.assignments);

    // Team-level rates
    const team_completion_rate =
      assignments.length > 0
        ? Math.round(
            (assignments.reduce((s, a) => s + Number(a.completion_pct ?? 0), 0) /
              assignments.length) *
              100,
          ) / 100
        : null;
    const totalScheduled = Array.from(perAssignment.values()).reduce((s, v) => s + v.scheduled, 0);
    const totalCompleted = Array.from(perAssignment.values()).reduce((s, v) => s + v.completed, 0);
    const team_adherence_rate = totalScheduled > 0 ? pct(totalCompleted, totalScheduled) : null;
    const overdue_rate = assignments.length > 0 ? pct(totals.overdue, assignments.length) : null;

    // Per-player risk map for enriching per-assignment rows
    const playerRisk = new Map<string, ComplianceRisk>();
    for (const [pid, s] of perPlayer.entries()) {
      const avg_completion_pct =
        s.completion_count > 0
          ? Math.round((s.completion_sum / s.completion_count) * 100) / 100
          : 0;
      const adherence_pct = s.adherence_den > 0 ? pct(s.adherence_num, s.adherence_den) : 100;
      playerRisk.set(
        pid,
        computeComplianceRisk({
          completion_pct: avg_completion_pct,
          adherence_pct,
          overdue_count: s.overdue,
          missed_sessions_7d: s.missed_7d,
        }),
      );
    }
    const zeroRisk: ComplianceRisk = {
      level: "low",
      score: 0,
      factors: { completion_pct: 100, adherence_pct: 100, overdue_count: 0, missed_sessions_7d: 0 },
    };
    const daysBetween = (isoDate: string) => {
      const a = Date.UTC(
        Number(today.slice(0, 4)),
        Number(today.slice(5, 7)) - 1,
        Number(today.slice(8, 10)),
      );
      const b = Date.UTC(
        Number(isoDate.slice(0, 4)),
        Number(isoDate.slice(5, 7)) - 1,
        Number(isoDate.slice(8, 10)),
      );
      return Math.floor((a - b) / 86400000);
    };

    // Active assignments (pending / in_progress)
    const active_assignments: TeamCorrectiveDashboard["active_assignments"] = [];
    for (const a of assignments) {
      if (a.status !== "pending" && a.status !== "in_progress") continue;
      const p = playerMap.get(a.player_id);
      if (!p) continue;
      const st = perAssignment.get(a.id) ?? { scheduled: 0, completed: 0, missed_7d: 0 };
      const adh = st.scheduled > 0 ? pct(st.completed, st.scheduled) : null;
      const end = (a.end_date as string | null) ?? null;
      const overdueDays = end && end < today ? daysBetween(end) : 0;
      active_assignments.push({
        assignment_id: a.id as string,
        player_id: a.player_id as string,
        player_name: p.full_name || `${p.first_name} ${p.last_name}`.trim(),
        jersey_number: p.jersey_number,
        program_id: a.program_id as string,
        program_name: (a.program?.name as string | undefined) ?? "—",
        status: a.status as CorrectiveAssignmentStatus,
        completion_pct: Number(a.completion_pct ?? 0),
        adherence_pct: adh,
        compliance_risk: playerRisk.get(a.player_id) ?? zeroRisk,
        start_date: a.start_date as string,
        end_date: end,
        days_overdue: overdueDays,
      });
    }
    active_assignments.sort((a, b) => b.days_overdue - a.days_overdue);

    const overdue_assignments: TeamCorrectiveDashboard["overdue_assignments"] = active_assignments
      .filter((a) => a.days_overdue > 0 && a.end_date)
      .map((a) => ({
        assignment_id: a.assignment_id,
        player_id: a.player_id,
        player_name: a.player_name,
        jersey_number: a.jersey_number,
        program_id: a.program_id,
        program_name: a.program_name,
        end_date: a.end_date as string,
        days_overdue: a.days_overdue,
        compliance_risk: a.compliance_risk,
      }));

    // Recently completed (last 30 days) — separate query because start_date may be older
    const from30 = isoDaysAgo(30);
    const { data: recentRows } = await supabase
      .from("corrective_assignments")
      .select("id,player_id,program_id,completion_pct,updated_at,program:corrective_programs(name)")
      .is("deleted_at", null)
      .eq("status", "completed")
      .gte("updated_at", from30)
      .order("updated_at", { ascending: false })
      .limit(50);

    const recently_completed: TeamCorrectiveDashboard["recently_completed"] = (
      (recentRows ?? []) as any[]
    )
      .map((a) => {
        const p = playerMap.get(a.player_id as string);
        if (!p) return null;
        return {
          assignment_id: a.id as string,
          player_id: a.player_id as string,
          player_name: p.full_name || `${p.first_name} ${p.last_name}`.trim(),
          jersey_number: p.jersey_number,
          program_id: a.program_id as string,
          program_name: (a.program?.name as string | undefined) ?? "—",
          completion_pct: Number(a.completion_pct ?? 0),
          completed_at: a.updated_at as string,
        };
      })
      .filter((r): r is TeamCorrectiveDashboard["recently_completed"][number] => r !== null);

    return {
      from_date: fromDate,
      to_date: toDate,
      totals,
      team_completion_rate,
      team_adherence_rate,
      overdue_rate,
      compliance_by_position,
      compliance_by_injury_type,
      weekly_trend,
      at_risk_players: at_risk_players.sort(
        (a, b) => b.compliance_risk.score - a.compliance_risk.score,
      ),
      top_non_adherent: top_non_adherent.slice(0, 10),
      active_assignments,
      overdue_assignments,
      recently_completed,
    };
  });

/* -------------------- RTP Readiness (decision-support) -------------------- */

export const getRtpReadiness = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { playerId: string }) => input)
  .handler(async ({ data, context }): Promise<RtpReadiness> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, [
      "players.view",
      "players.manage",
      "injuries.view",
      "injuries.manage",
    ]);

    const from = isoDaysAgo(30);
    const seven = isoDaysAgo(7);
    const today = todayIso();

    const [openInjuryRes, wellnessRes, srpeRes, correctiveAnalytics, thresholdRes] =
      await Promise.all([
        supabase
          .from("injuries")
          .select(
            "id,injury_type,severity,status,injured_on,expected_return_date,actual_return_date",
          )
          .eq("player_id", data.playerId)
          .is("deleted_at", null)
          .in("status", ["active", "recovering"])
          .order("injured_on", { ascending: false })
          .limit(1),
        supabase
          .from("wellness_submissions")
          .select("submission_date,score")
          .eq("player_id", data.playerId)
          .gte("submission_date", seven),
        supabase
          .from("srpe_submissions")
          .select("session_date,session_load")
          .eq("player_id", data.playerId)
          .gte("session_date", from),
        computeAssignmentAnalytics(supabase, data.playerId),
        supabase.from("site_settings").select("value").eq("key", "wellness_scoring").maybeSingle(),
      ]);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const openInjury = (openInjuryRes.data as any[])?.[0] ?? null;
    const wellnessRows = (wellnessRes.data ?? []) as Array<{
      submission_date: string;
      score: number | null;
    }>;
    const srpeRows = (
      (srpeRes.data ?? []) as Array<{
        session_date: string;
        session_load: number | string | null;
      }>
    ).map((r) => ({
      session_date: r.session_date,
      session_load: Number(r.session_load ?? 0),
    }));

    // Wellness readiness (0-100)
    const cfg = (thresholdRes.data?.value ?? {}) as {
      thresholds?: { green?: number; amber?: number };
    };
    const thresholds = {
      green: Number(cfg.thresholds?.green ?? 75),
      amber: Number(cfg.thresholds?.amber ?? 50),
    };
    let sumWell = 0;
    let nWell = 0;
    let redFlagDays = 0;
    for (const w of wellnessRows) {
      if (w.score === null) continue;
      const s = Number(w.score);
      sumWell += s;
      nWell += 1;
      if (s < thresholds.amber) redFlagDays += 1;
    }
    const avg7 = nWell > 0 ? Math.round((sumWell / nWell) * 100) / 100 : null;
    const wellness_component = clamp((avg7 ?? 60) - redFlagDays * 10, 0, 100);

    // Load readiness (0-100)
    // Reuse acute/chronic loads over last 28 days from srpe rows
    const chronic28 = srpeRows.reduce((s, r) => s + r.session_load, 0);
    let acute7 = 0;
    for (const r of srpeRows) if (r.session_date >= seven) acute7 += r.session_load;
    const acwr = chronic28 > 0 ? Math.round((acute7 / 7 / (chronic28 / 28)) * 100) / 100 : null;
    const dailyLoads = new Map<string, number>();
    for (const r of srpeRows)
      dailyLoads.set(r.session_date, (dailyLoads.get(r.session_date) ?? 0) + r.session_load);
    const last7Loads: number[] = [];
    for (let i = 6; i >= 0; i--) last7Loads.push(dailyLoads.get(isoDaysAgo(i)) ?? 0);
    const mean = last7Loads.reduce((a, b) => a + b, 0) / (last7Loads.length || 1);
    const variance =
      last7Loads.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / (last7Loads.length || 1);
    const stdev = Math.sqrt(variance);
    const monotony = mean > 0 && stdev > 0 ? Math.round((mean / stdev) * 100) / 100 : null;
    const strain = monotony !== null ? Math.round(acute7 * monotony * 100) / 100 : null;
    const inSafeZone = acwr !== null && acwr >= 0.8 && acwr <= 1.3;
    let load_component = 100;
    if (acwr !== null) {
      if (acwr < 0.8 || acwr > 1.5) load_component -= 40;
      else if (acwr > 1.3) load_component -= 20;
    }
    if (monotony !== null && monotony >= 2) load_component -= 20;
    load_component = clamp(load_component, 0, 100);

    // Injury readiness
    let injury_component = 100;
    let days_to_expected: number | null = null;
    if (openInjury) {
      const status = openInjury.status as string;
      if (openInjury.expected_return_date) {
        const exp = Date.parse((openInjury.expected_return_date as string) + "T00:00:00Z");
        const now = Date.parse(today + "T00:00:00Z");
        days_to_expected = Math.round((exp - now) / 86400000);
        if (days_to_expected > 0) injury_component = clamp(50 - days_to_expected, 0, 50);
        else injury_component = 50; // reached expected date but not cleared
      } else {
        injury_component = status === "recovering" ? 30 : 0;
      }
    }

    // Corrective readiness
    const corrective_component =
      Math.round(
        (0.6 * correctiveAnalytics.analytics.overall_completion_pct +
          0.4 * correctiveAnalytics.analytics.adherence_pct) *
          100,
      ) / 100;

    const overall = Math.round(
      0.35 * injury_component +
        0.25 * wellness_component +
        0.2 * load_component +
        0.2 * corrective_component,
    );

    // HARD RULE: an active/recovering injury can never be "ready".
    let level: RtpReadiness["level"];
    if (openInjury) {
      level = overall < 40 ? "not_ready" : "monitor";
    } else {
      level = overall < 40 ? "not_ready" : overall < 70 ? "monitor" : "ready";
    }

    return {
      overall,
      level,
      components: {
        injury: Math.round(injury_component),
        wellness: Math.round(wellness_component),
        load: Math.round(load_component),
        corrective: Math.round(corrective_component),
      },
      factors: {
        open_injury: openInjury
          ? {
              id: openInjury.id as string,
              type: openInjury.injury_type as string,
              severity: openInjury.severity as string,
              status: openInjury.status as string,
              expected_return_date: openInjury.expected_return_date as string | null,
              days_to_expected,
            }
          : null,
        wellness: { avg7, red_flag_days: redFlagDays },
        load: { acwr, monotony, strain, in_safe_zone: inSafeZone },
        corrective: {
          completion_pct: correctiveAnalytics.analytics.overall_completion_pct,
          adherence_pct: correctiveAnalytics.analytics.adherence_pct,
          compliance_risk: correctiveAnalytics.analytics.compliance_risk.level,
        },
      },
      notice:
        "Decision-support only. Medical staff retain final Return-to-Play authority. RTP scores never change injury records, availability, or player status automatically.",
    };
  });
