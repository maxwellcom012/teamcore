// Player Analysis — staff data source.
//
// Squad-wide dataset for the Player Analysis page: match metadata (including
// the analyst's stored attacking direction), every participation row, every
// own-team event with its coordinates and period, and the player directory.
//
// The dataset shape itself is built by the single shared builder in
// player-analysis-dataset.server.ts, so the staff page and the player
// self-view can never drift apart.

import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission } from "@/lib/require-permission";
import type { PlayerAnalysisDataset } from "@/lib/player-analysis";

export const getPlayerAnalysisDataset = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<PlayerAnalysisDataset> => {
    const { supabase, userId } = context;
    // Staff-only keys: players hold "stats.view", so it must NOT appear
    // here — this dataset contains every squad member's events.
    await requireAnyPermission(supabase, userId, [
      "stats.manage",
      "players.view",
      "players.manage",
      "match_analysis.view",
      "match_analysis.manage",
      "match_analysis.review",
    ]);

    const { getCachedPlayerAnalysisDataset } = await import(
      "@/lib/player-analysis-dataset.server"
    );
    return getCachedPlayerAnalysisDataset();
  });
