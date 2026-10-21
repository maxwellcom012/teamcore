import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission } from "@/lib/require-permission";
import { teamAnalysisRequest } from "./team-analysis-contract";

export const getTeamAnalysis = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => teamAnalysisRequest.parse(input))
  .handler(async ({ context, data }) => {
    await requireAnyPermission(context.supabase, context.userId, ["players.view", "players.manage", "match_analysis.view", "match_analysis.manage", "match_analysis.review"]);
    // Sequence-dependent results retain the existing sequence permission gate.
    if (["attacking", "defending", "transitions", "intelligence", "sequences"].includes(data.section)) {
      await requireAnyPermission(context.supabase, context.userId, ["match_analysis.view", "match_analysis.manage", "match_analysis.tag", "match_analysis.review"]);
    }
    const { readTeamAnalysis } = await import("./team-analysis.server");
    const bundle = await readTeamAnalysis(context.supabase, data.filters, data.sequenceFilter as import("@/lib/sequences").SequenceFilter | undefined);
    return { matches: bundle.matches, result: bundle[data.section] };
  });

export const getTeamAnalysisMatchOptions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireAnyPermission(context.supabase, context.userId, ["players.view", "players.manage", "match_analysis.view", "match_analysis.manage", "match_analysis.review"]);
    const { readTeamAnalysisMatches } = await import("./team-analysis.server");
    return { matches: await readTeamAnalysisMatches(context.supabase) };
  });