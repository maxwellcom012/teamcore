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

export type QuestionInput = {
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

export type WellnessAnswerInput = {
  question_id: string;
  question_key: string;
  value: number;
  note?: string | null;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalizeQuestion(row: any): WellnessQuestion {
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

export function toDbFields(input: QuestionInput) {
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

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function resolveMyPlayerId(supabase: any, userId: string): Promise<string> {
  // Resolve the caller's own player row. We intentionally do NOT filter
  // `deleted_at is null` here: personal dashboards (wellness, sRPE,
  // correctives) must keep working for the caller even if a staff member
  // soft-deleted their player row, matching the behaviour of getMe().
  const { data, error } = await supabase
    .from("players")
    .select("id,deleted_at")
    .eq("profile_id", userId)
    .order("deleted_at", { ascending: true, nullsFirst: true })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("No player profile linked to your account");
  return data.id as string;
}

export async function computeScore(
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

  const byId = new Map<string, WellnessQuestion>();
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
