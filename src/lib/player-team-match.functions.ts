import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requirePlayerMatchAccess } from "@/lib/player-match-access";
import { playerTeamMatchSummary } from "@/lib/player-team-match";
import type { TeamStatisticEventRow, TeamStatisticMatchRow } from "@/lib/team-statistics";
import { fetchAllRows } from "@/lib/supabase-paging";

export const listMyTeamMatches = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) =>
    fetchAllRows<{
      id: string;
      opponent_name: string;
      kickoff_at: string;
      score_own: number | null;
      score_opponent: number | null;
    }>((from, to) =>
      context.supabase
        .from("matches")
        .select("id,opponent_name,kickoff_at,score_own,score_opponent")
        .is("deleted_at", null)
        .order("id")
        .range(from, to),
    ),
  );

export const getMyTeamMatch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ matchId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await requirePlayerMatchAccess(context.supabase, context.userId, data.matchId);
    const { data: match, error } = await context.supabase
      .from("matches")
      .select(
        "id,kickoff_at,season_id,competition_type,competition_name,opponent_name,venue_type,duration_minutes,score_own,score_opponent,status,abandoned,attack_direction",
      )
      .eq("id", data.matchId)
      .is("deleted_at", null)
      .single();
    if (error || !match) throw new Error("Match unavailable");
    const { getMatchEventsFromSnapshots } = await import("@/lib/match-event-snapshots.server");
    const events = await getMatchEventsFromSnapshots<TeamStatisticEventRow>(
      [data.matchId],
      [
        "id",
        "match_id",
        "player_id",
        "related_player_id",
        "parent_event_id",
        "event_type",
        "outcome",
        "side",
        "period",
        "minute",
        "second",
        "tags",
        "x_start",
        "y_start",
        "x_end",
        "y_end",
        "body_part",
        "set_piece",
        "metadata",
      ],
    );
    // No raw rows, identifiers, metadata, players or per-player accumulators
    // cross this boundary. No shared response cache for player results.
    return {
      match,
      ...playerTeamMatchSummary({
        matches: [match as unknown as TeamStatisticMatchRow],
        events,
        participations: [],
      }),
    };
  });
