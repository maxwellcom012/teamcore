// Phase 2 — server functions for the Match & Analysis settings row.
// Reads are open to signed-in staff (the workspace needs the defaults); writes
// require match_analysis.settings or settings.manage.

import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission } from "@/lib/require-permission";
import {
  DEFAULT_ANALYSIS_SETTINGS,
  mergeAnalysisSettings,
  type MatchAnalysisSettings,
} from "./analysis-settings.shared";

const MANAGE = ["match_analysis.settings", "settings.manage"];

export const getMatchAnalysisSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<MatchAnalysisSettings> => {
    const { supabase } = context;
    const { data, error } = await supabase
      .from("match_analysis_settings")
      .select("workspace,visualization,preferences")
      .eq("id", true)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return DEFAULT_ANALYSIS_SETTINGS;
    return mergeAnalysisSettings(data as never);
  });

export const updateMatchAnalysisSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: Partial<MatchAnalysisSettings>) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, MANAGE);
    const merged = mergeAnalysisSettings({
      workspace: data.workspace as never,
      visualization: data.visualization as never,
      preferences: data.preferences as never,
    });
    const { error } = await supabase.from("match_analysis_settings").upsert(
      {
        id: true,
        workspace: merged.workspace as never,
        visualization: merged.visualization as never,
        preferences: merged.preferences as never,
        updated_by: userId,
      },
      { onConflict: "id" },
    );
    if (error) throw new Error(error.message);
    return { ok: true };
  });
