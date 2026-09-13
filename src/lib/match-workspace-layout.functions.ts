// Per-analyst, per-match Tagging Workspace layout persistence.
// RLS scopes every row to the calling user; the validator rejects malformed
// layout payloads before they ever reach the database.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const widgetBoxSchema = z.object({
  id: z.string().min(1).max(64),
  x: z.number().int().min(0).max(11),
  y: z.number().int().min(0).max(400),
  w: z.number().int().min(1).max(12),
  h: z.number().int().min(1).max(400),
  hidden: z.boolean(),
});

// Overlay ("floating window") mode: pixel geometry plus per-window opacity.
const floatWindowSchema = z.object({
  id: z.string().min(1).max(64),
  x: z.number().min(0).max(20000),
  y: z.number().min(0).max(20000),
  w: z.number().min(40).max(20000),
  h: z.number().min(24).max(20000),
  opacity: z.number().min(0.2).max(1),
  z: z.number().int().min(0).max(10000),
  collapsed: z.boolean(),
  hidden: z.boolean(),
});

const floatLayoutSchema = z.object({
  version: z.number().int().min(1).max(100),
  dock: z.enum(["left", "right"]),
  windows: z.array(floatWindowSchema).max(40),
});

const layoutSchema = z.object({
  version: z.number().int().min(1).max(100),
  columns: z.number().int().min(1).max(12),
  widgets: z.array(widgetBoxSchema).max(40),
  mode: z.enum(["grid", "float"]).optional(),
  float: floatLayoutSchema.optional(),
});

export const getWorkspaceLayout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { matchId: string }) =>
    z.object({ matchId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("match_workspace_layouts")
      .select("layout, updated_at")
      .eq("match_id", data.matchId)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) return null;
    return {
      layout: row.layout as z.infer<typeof layoutSchema>,
      updated_at: row.updated_at as string,
    };
  });




export const saveWorkspaceLayout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { matchId: string; layout: unknown }) =>
    z.object({ matchId: z.string().uuid(), layout: layoutSchema }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("match_workspace_layouts")
      .upsert(
        { match_id: data.matchId, user_id: context.userId, layout: data.layout },
        { onConflict: "match_id,user_id" },
      )
      .select("updated_at")
      .single();
    if (error) throw new Error(error.message);
    return { updated_at: row.updated_at as string };
  });

export const resetWorkspaceLayout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { matchId: string }) =>
    z.object({ matchId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("match_workspace_layouts")
      .delete()
      .eq("match_id", data.matchId)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
