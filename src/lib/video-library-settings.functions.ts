// Video Library governance — one club-wide settings row that decides who can
// share, who can assign, whether players may download, and the clip defaults.
//
// Reading is open to any signed-in account because the library UI needs to know
// what it is allowed to offer. Writing requires `video_library.settings`.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requirePermission } from "@/lib/require-permission";

const SELECT =
  "id, players_enabled, players_can_download, staff_can_share, notify_on_assign, default_pre_roll_ms, default_post_roll_ms, max_clips_per_download, max_download_mb, retention_days, updated_at";

export interface VideoLibrarySettings {
  id: string;
  players_enabled: boolean;
  players_can_download: boolean;
  staff_can_share: boolean;
  notify_on_assign: boolean;
  default_pre_roll_ms: number;
  default_post_roll_ms: number;
  max_clips_per_download: number;
  max_download_mb: number;
  retention_days: number;
  updated_at: string;
}

export const VIDEO_LIBRARY_SETTINGS_FALLBACK: Omit<VideoLibrarySettings, "id" | "updated_at"> = {
  players_enabled: true,
  players_can_download: false,
  staff_can_share: true,
  notify_on_assign: true,
  default_pre_roll_ms: 3000,
  default_post_roll_ms: 2000,
  max_clips_per_download: 60,
  max_download_mb: 2048,
  retention_days: 90,
};

export const getVideoLibrarySettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("video_library_settings")
      .select(SELECT)
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return (data as VideoLibrarySettings | null) ?? null;
  });

const patchSchema = z.object({
  players_enabled: z.boolean().optional(),
  players_can_download: z.boolean().optional(),
  staff_can_share: z.boolean().optional(),
  notify_on_assign: z.boolean().optional(),
  default_pre_roll_ms: z.number().int().min(0).max(30_000).optional(),
  default_post_roll_ms: z.number().int().min(0).max(30_000).optional(),
  max_clips_per_download: z.number().int().min(1).max(500).optional(),
  max_download_mb: z.number().int().min(50).max(20_000).optional(),
  retention_days: z.number().int().min(1).max(730).optional(),
});

export const updateVideoLibrarySettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => patchSchema.parse(input))
  .handler(async ({ data, context }) => {
    await requirePermission(context.supabase, context.userId, "video_library.settings");
    if (Object.keys(data).length === 0) return { ok: true };
    const { data: existing, error: readError } = await context.supabase
      .from("video_library_settings")
      .select("id")
      .limit(1)
      .maybeSingle();
    if (readError) throw new Error(readError.message);
    if (!existing) throw new Error("Video library settings row is missing");

    const { error } = await context.supabase
      .from("video_library_settings")
      .update({ ...data, updated_by: context.userId })
      .eq("id", existing.id);
    if (error) {
      throw new Error(
        error.message.includes("row-level security")
          ? "You do not have permission to change video library settings"
          : error.message,
      );
    }
    return { ok: true };
  });
