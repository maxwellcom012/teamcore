// Phase 14B.1 — Player Statistics Engine data source
//
// Server function that fetches the raw dataset the Player Statistics Engine
// consumes for a single player: match metadata, participation rows, and any
// match events involving the player (as scorer / assister / carded / etc.).
//
// The engine itself is a pure library; this file is the ONLY DB glue.

import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission } from "@/lib/require-permission";
import { fetchAllRows } from "@/lib/supabase-paging";
import { privateEvents } from "@/lib/player-private-data";
import type {
  PlayerStatisticsDataset,
  StatisticEventRow,
  StatisticMatchRow,
  StatisticParticipationRow,
} from "@/lib/player-statistics";

/**
 * Everything the Player Statistics Engine needs for one player. Non-competitive
 * or scheduled-only matches are included; the engine's filters decide what
 * counts. The engine ignores unknown fields, so we only project what it uses.
 */
export const getPlayerStatisticsDataset = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { playerId: string }) => input)
  .handler(async ({ data, context }): Promise<PlayerStatisticsDataset> => {
    const { supabase, userId } = context;
    // Players may always view their own statistics; staff needs stats/players
    // permissions to view any player.
    const { data: ownPlayer } = await supabase
      .from("players")
      .select("id")
      .eq("profile_id", userId)
      .maybeSingle();
    const isSelf = ownPlayer?.id === data.playerId;
    if (!isSelf) {
      // Staff-only keys: players hold "stats.view", so it must NOT appear
      // here — otherwise any player could read a teammate's full dataset.
      await requireAnyPermission(supabase, userId, [
        "stats.manage",
        "players.view",
        "players.manage",
      ]);
    }

    // 1) Participation rows for this player.
    const { data: pRows, error: pErr } = await supabase
      .from("match_participations")
      .select(
        "match_id,player_id,is_starter,minute_in,minute_out,minutes_played,position,is_captain",
      )
      .eq("player_id", data.playerId)
      .is("deleted_at", null);
    if (pErr) throw new Error(pErr.message);

    const participations = (pRows ?? []) as StatisticParticipationRow[];
    const matchIds = Array.from(new Set(participations.map((p) => p.match_id)));

    if (matchIds.length === 0) {
      return { matches: [], participations: [], events: [] };
    }

    // 2) Match metadata for those matches.
    const { data: mRows, error: mErr } = await supabase
      .from("matches")
      .select(
        "id,kickoff_at,season_id,competition_type,competition_name,venue_type,duration_minutes,abandoned",
      )
      .in("id", matchIds)
      .is("deleted_at", null);
    if (mErr) throw new Error(mErr.message);
    const matches = (mRows ?? []) as StatisticMatchRow[];

    // 3) Events on those matches that involve the player as primary actor
    //    OR as the related actor (e.g. assist credited via related_player_id).
    // Paged read: one Data API response is capped at 1,000 rows.
    const events = isSelf
      ? await (async () => {
          const { data: rows, error } = await supabase.rpc("my_private_match_events", {});
          if (error) throw new Error(error.message);
          return privateEvents(rows);
        })()
      : await fetchAllRows<StatisticEventRow>((from, to) =>
          supabase
            .from("match_events")
            .select(
              "id,match_id,player_id,related_player_id,event_type,outcome,tags,x_start,y_start,minute,second",
            )
            .in("match_id", matchIds)
            .or(`player_id.eq.${data.playerId},related_player_id.eq.${data.playerId}`)
            .is("deleted_at", null)
            .order("id", { ascending: true })
            .range(from, to),
        );

    return { matches, participations, events };
  });
