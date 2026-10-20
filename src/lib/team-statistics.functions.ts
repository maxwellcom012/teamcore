// Phase 14B.2 — Team Statistics Engine data source.
//
// Server function returning the raw dataset the Team Statistics Engine
// consumes: match metadata (including scores), participation rows, and
// match events across the whole squad. Pure DB glue — the engine itself
// filters, indexes, and computes.

import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission } from "@/lib/require-permission";
import { fetchRowsByMatch } from "@/lib/supabase-paging";
import type {
  TeamStatisticEventRow,
  TeamStatisticMatchRow,
  TeamStatisticParticipationRow,
  TeamStatisticsDataset,
} from "@/lib/team-statistics";

export const getTeamStatisticsDataset = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<TeamStatisticsDataset> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, [
      "players.view",
      "players.manage",
      "match_analysis.view",
      "match_analysis.manage",
      "match_analysis.review",
    ]);

    // 1) Matches — full team history.
    const { data: mRows, error: mErr } = await supabase
      .from("matches")
      .select(
        "id,kickoff_at,season_id,competition_type,competition_name,opponent_name,venue_type,duration_minutes,score_own,score_opponent,status,abandoned,attack_direction",
      )
      .is("deleted_at", null);
    if (mErr) throw new Error(mErr.message);
    const matches = (mRows ?? []) as TeamStatisticMatchRow[];

    if (matches.length === 0) {
      return { matches: [], participations: [], events: [] };
    }
    const matchIds = matches.map((m) => m.id);

    // 2) Participation rows on those matches.
    const { data: pRows, error: pErr } = await supabase
      .from("match_participations")
      .select("match_id,player_id,minutes_played")
      .in("match_id", matchIds)
      .is("deleted_at", null);
    if (pErr) throw new Error(pErr.message);
    const participations = (pRows ?? []) as TeamStatisticParticipationRow[];

    // 3) Events on those matches — keyset-paged per match (never OFFSET), so
    //    each request stays constant-cost as the table grows to millions of
    //    rows, and no truncated history can slip through the 1,000-row cap.
    const events = await fetchRowsByMatch<TeamStatisticEventRow>(matchIds, (matchId, after, limit) => {
      let q = supabase
        .from("match_events")
        .select(
          "id,match_id,player_id,related_player_id,possession_id,event_type,outcome,side,tags,period,minute,second,x_start,y_start,x_end,y_end,body_part,set_piece,metadata",
        )
        .eq("match_id", matchId)
        .is("deleted_at", null);
      if (after) q = q.gt("id", after);
      return q.order("id", { ascending: true }).limit(limit);
    });

    return { matches, participations, events };
  });
