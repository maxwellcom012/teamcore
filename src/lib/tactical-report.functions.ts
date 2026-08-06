// AI Tactical Match Report — server functions (thin wrappers only).

import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission } from "@/lib/require-permission";
import type { MatchAnalysisSummary } from "@/lib/tactical-report/summary";
import type { TacticalReport } from "@/lib/tactical-report/report-types";

export const generateTacticalReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { matchId: string; summary: MatchAnalysisSummary }) => {
    if (!input || typeof input.matchId !== "string" || !input.summary) {
      throw new Error("matchId and summary are required");
    }
    return input;
  })
  .handler(async ({ data, context }): Promise<TacticalReport> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, [
      "match_analysis.view",
      "match_analysis.manage",
      "match_analysis.tag",
    ]);
    const { generateTacticalReportWithAI } = await import("@/lib/tactical-report/generate.server");
    return generateTacticalReportWithAI(data.summary);
  });
