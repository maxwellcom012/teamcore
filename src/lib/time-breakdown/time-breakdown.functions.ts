import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requirePermission } from "@/lib/require-permission";
import type { StoredActionRow } from "./core/types";

const halfSchema = z.union([z.literal(1), z.literal(2)]);
const categorySchema = z.enum(["attacking", "defending"]);

const rowSchema = z.object({
  action_key: z.string().min(1),
  action_label: z.string().min(1),
  category: categorySchema,
  total_count: z.number().int().nonnegative(),
  good_count: z.number().int().nonnegative(),
  bad_count: z.number().int().nonnegative(),
  timestamps_seconds: z.array(z.number().int().nonnegative()),
});

export const getMatchTimeBreakdown = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: { matchId: string }) =>
    z.object({ matchId: z.string().uuid() }).parse(v),
  )
  .handler(async ({ data, context }): Promise<StoredActionRow[]> => {
    const { supabase } = context;
    const { data: rows, error } = await supabase
      .from("match_time_breakdown_actions")
      .select(
        "id,match_id,half,category,action_key,action_label,total_count,good_count,bad_count,timestamps_seconds,source_filename,uploaded_at",
      )
      .eq("match_id", data.matchId)
      .order("half", { ascending: true })
      .order("category", { ascending: true })
      .order("total_count", { ascending: false });
    if (error) throw new Error(error.message);
    return (rows ?? []) as unknown as StoredActionRow[];
  });

export const upsertMatchTimeBreakdown = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (v: {
      matchId: string;
      half: 1 | 2;
      sourceFilename?: string;
      rows: Array<z.infer<typeof rowSchema>>;
    }) =>
      z
        .object({
          matchId: z.string().uuid(),
          half: halfSchema,
          sourceFilename: z.string().optional(),
          rows: z.array(rowSchema),
        })
        .parse(v),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "match_analysis.manage");

    // Replace the half atomically: delete then insert.
    const { error: delErr } = await supabase
      .from("match_time_breakdown_actions")
      .delete()
      .eq("match_id", data.matchId)
      .eq("half", data.half);
    if (delErr) throw new Error(delErr.message);

    if (data.rows.length === 0) return { ok: true, inserted: 0 };

    const payload = data.rows.map((r) => ({
      match_id: data.matchId,
      half: data.half,
      category: r.category,
      action_key: r.action_key,
      action_label: r.action_label,
      total_count: r.total_count,
      good_count: r.good_count,
      bad_count: r.bad_count,
      timestamps_seconds: r.timestamps_seconds,
      source_filename: data.sourceFilename ?? null,
      uploaded_by: userId,
    }));
    const { error: insErr } = await supabase
      .from("match_time_breakdown_actions")
      .insert(payload);
    if (insErr) throw new Error(insErr.message);
    return { ok: true, inserted: payload.length };
  });

export const deleteMatchTimeBreakdown = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: { matchId: string; half?: 1 | 2 }) =>
    z.object({ matchId: z.string().uuid(), half: halfSchema.optional() }).parse(v),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "match_analysis.manage");
    let q = supabase
      .from("match_time_breakdown_actions")
      .delete()
      .eq("match_id", data.matchId);
    if (data.half) q = q.eq("half", data.half);
    const { error } = await q;
    if (error) throw new Error(error.message);
    return { ok: true };
  });
