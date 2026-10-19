// Phase 3 — video source persistence for the Tagging Workspace.
// One row per (match, period): a half's video is either a local file the
// analyst re-attaches per session, an http(s) video URL, or (future) a
// server-stored asset. Permissions mirror the tagging engine: view to read,
// tag/manage to change.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requirePermission } from "@/lib/require-permission";

const PERIODS = ["first_half", "second_half", "extra_time_first", "extra_time_second"] as const;

const upsertSchema = z.object({
  match_id: z.string().uuid(),
  period: z.enum(PERIODS),
  kind: z.enum(["local_file", "url", "server"]),
  source_url: z.string().trim().max(2000).url().nullable().optional(),
  file_name: z.string().trim().max(400).nullable().optional(),
  file_size: z.number().int().min(0).max(50_000_000_000).nullable().optional(),
  mime_type: z.string().trim().max(120).nullable().optional(),
  duration_ms: z
    .number()
    .int()
    .min(0)
    .max(48 * 3600_000)
    .nullable()
    .optional(),
  clock_offset_ms: z
    .number()
    .int()
    .min(0)
    .max(6 * 3600_000),
  label: z.string().trim().max(200).nullable().optional(),
});

const metaSchema = z.object({
  id: z.string().uuid(),
  duration_ms: z
    .number()
    .int()
    .min(0)
    .max(48 * 3600_000)
    .nullable()
    .optional(),
  clock_offset_ms: z
    .number()
    .int()
    .min(0)
    .max(6 * 3600_000)
    .optional(),
});

const SELECT =
  "id, match_id, period, kind, source_url, file_name, file_size, mime_type, duration_ms, clock_offset_ms, label, created_at, updated_at";

export const listVideoSources = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { matchId: string }) =>
    z.object({ matchId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("match_video_sources")
      .select(SELECT)
      .eq("match_id", data.matchId)
      .order("period", { ascending: true });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const upsertVideoSource = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => upsertSchema.parse(input))
  .handler(async ({ data, context }) => {
    await requirePermission(context.supabase, context.userId, "match_analysis.tag");
    const url = data.source_url ?? null;
    if (data.kind === "url") {
      if (!url || !(url.startsWith("http://") || url.startsWith("https://"))) {
        throw new Error("A valid http(s) video URL is required for URL sources");
      }
    }
    if (data.kind === "local_file" && !data.file_name) {
      throw new Error("A file name is required for local video files");
    }
    const { data: row, error } = await context.supabase
      .from("match_video_sources")
      .upsert(
        {
          match_id: data.match_id,
          period: data.period,
          kind: data.kind,
          source_url: data.kind === "url" ? url : null,
          file_name: data.file_name ?? null,
          file_size: data.file_size ?? null,
          mime_type: data.mime_type ?? null,
          duration_ms: data.duration_ms ?? null,
          clock_offset_ms: data.clock_offset_ms,
          label: data.label ?? null,
          created_by: context.userId,
        },
        { onConflict: "match_id,period" },
      )
      .select(SELECT)
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const updateVideoSourceMeta = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => metaSchema.parse(input))
  .handler(async ({ data, context }) => {
    await requirePermission(context.supabase, context.userId, "match_analysis.tag");
    const patch: { duration_ms?: number | null; clock_offset_ms?: number } = {};
    if (data.duration_ms !== undefined) patch.duration_ms = data.duration_ms;
    if (data.clock_offset_ms !== undefined) patch.clock_offset_ms = data.clock_offset_ms;
    if (!Object.keys(patch).length) return { ok: true };
    const { error } = await context.supabase
      .from("match_video_sources")
      .update(patch)
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteVideoSource = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await requirePermission(context.supabase, context.userId, "match_analysis.tag");
    const { error } = await context.supabase.from("match_video_sources").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
