// Wellness PDF report — data fetcher (staff only).
// Thin server-function wrapper: all aggregation lives in
// wellness-report.shared.ts, all rendering in wellness-report-pdf.ts.

import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission } from "@/lib/require-permission";
import {
  resolveReportRange,
  type WellnessReportData,
  type WellnessReportMode,
  type WellnessReportSubmission,
} from "@/lib/wellness-report.shared";

const MODES: WellnessReportMode[] = ["daily", "weekly", "monthly"];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const getWellnessReport = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { mode: WellnessReportMode; date: string }) => {
    if (!input || !MODES.includes(input.mode)) throw new Error("Invalid report mode");
    if (!DATE_RE.test(input.date)) throw new Error("Invalid date");
    return input;
  })
  .handler(async ({ data, context }): Promise<WellnessReportData> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["wellness.view", "wellness.manage"]);

    const range = resolveReportRange(data.mode, data.date);

    const [playersRes, subsRes, questionsRes, settingRes] = await Promise.all([
      supabase
        .from("players")
        .select("id,full_name,first_name,last_name,jersey_number,primary_position")
        .is("deleted_at", null)
        .order("last_name"),
      supabase
        .from("wellness_submissions")
        .select("id,player_id,submission_date,score,submitted_at")
        .gte("submission_date", range.from)
        .lte("submission_date", range.to)
        .order("submitted_at", { ascending: false }),
      supabase
        .from("wellness_questions")
        .select("id,label,scale_min,scale_max")
        .eq("is_active", true)
        .order("sort_order", { ascending: true }),
      supabase.from("site_settings").select("value").eq("key", "wellness_scoring").maybeSingle(),
    ]);
    if (playersRes.error) throw new Error(playersRes.error.message);
    if (subsRes.error) throw new Error(subsRes.error.message);
    if (questionsRes.error) throw new Error(questionsRes.error.message);

    const cfg = (settingRes.data?.value ?? {}) as {
      thresholds?: { green?: number; amber?: number };
    };
    const thresholds = {
      green: Number(cfg.thresholds?.green ?? 75),
      amber: Number(cfg.thresholds?.amber ?? 50),
    };

    const subIds = (subsRes.data ?? []).map((s) => s.id);
    const answersBySub = new Map<string, Array<{ question_id: string; value: number }>>();
    if (subIds.length > 0) {
      const { data: answers, error: aErr } = await supabase
        .from("wellness_answers")
        .select("submission_id,question_id,value")
        .in("submission_id", subIds);
      if (aErr) throw new Error(aErr.message);
      for (const a of answers ?? []) {
        const list = answersBySub.get(a.submission_id) ?? [];
        list.push({ question_id: a.question_id, value: Number(a.value) });
        answersBySub.set(a.submission_id, list);
      }
    }

    const submissions: WellnessReportSubmission[] = (subsRes.data ?? []).map((s) => ({
      id: s.id,
      player_id: s.player_id,
      submission_date: s.submission_date,
      score: s.score,
      answers: answersBySub.get(s.id) ?? [],
    }));

    return {
      mode: data.mode,
      range,
      thresholds,
      questions: (questionsRes.data ?? []).map((q) => ({
        id: q.id,
        label: q.label,
        scale_min: q.scale_min,
        scale_max: q.scale_max,
      })),
      players: (playersRes.data ?? []).map((p) => ({
        player_id: p.id,
        full_name: p.full_name || `${p.first_name} ${p.last_name}`.trim(),
        jersey_number: p.jersey_number,
        primary_position: p.primary_position,
      })),
      submissions,
    };
  });
