// Phase 14B.3 — Match Statistics Center: squad-wide dataset fetch.
//
// Returns the shape the Player Statistics Engine consumes for the whole
// squad (matches + all participations + all events across every player),
// plus a lightweight player directory used by the UI for name/position
// columns. Pure DB glue — engines do all filtering and math.

import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission } from "@/lib/require-permission";
import { fetchRowsByMatch } from "@/lib/supabase-paging";
import type {
  PlayerStatisticsDataset,
  StatisticEventRow,
  StatisticMatchRow,
  StatisticParticipationRow,
} from "@/lib/player-statistics";

export interface SquadPlayerDirectoryEntry {
  id: string;
  display_name: string;
  primary_position: string | null;
}

export interface SquadStatisticsDataset {
  dataset: PlayerStatisticsDataset;
  players: SquadPlayerDirectoryEntry[];
}

export const getSquadStatisticsDataset = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<SquadStatisticsDataset> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, [
      "players.view",
      "players.manage",
      "match_analysis.view",
      "match_analysis.manage",
      "match_analysis.review",
    ]);

    // Match metadata.
    const { data: mRows, error: mErr } = await supabase
      .from("matches")
      .select(
        "id,kickoff_at,season_id,competition_type,competition_name,venue_type,duration_minutes,abandoned",
      )
      .is("deleted_at", null);
    if (mErr) throw new Error(mErr.message);
    const matches = (mRows ?? []) as StatisticMatchRow[];

    if (matches.length === 0) {
      return { dataset: { matches: [], participations: [], events: [] }, players: [] };
    }
    const matchIds = matches.map((m) => m.id);

    // Every participation row for those matches.
    const { data: pRows, error: pErr } = await supabase
      .from("match_participations")
      .select(
        "match_id,player_id,is_starter,minute_in,minute_out,minutes_played,position,is_captain",
      )
      .in("match_id", matchIds)
      .is("deleted_at", null);
    if (pErr) throw new Error(pErr.message);
    const participations = (pRows ?? []) as StatisticParticipationRow[];

    // Every event with a primary or related player.
    // Paged read: one Data API response is capped at 1,000 rows.
    const events = await fetchRowsByMatch<StatisticEventRow>(matchIds, (matchId, after, limit) => {
      let q = supabase
        .from("match_events")
        .select("id,match_id,player_id,related_player_id,event_type,outcome,tags")
        .eq("match_id", matchId)
        .is("deleted_at", null);
      if (after) q = q.gt("id", after);
      return q.order("id", { ascending: true }).limit(limit);
    });

    // Player directory for name/position columns in the squad table.
    const { data: plRows, error: plErr } = await supabase
      .from("players")
      .select("id,display_name,full_name,first_name,last_name,primary_position")
      .is("deleted_at", null);
    if (plErr) throw new Error(plErr.message);
    const players: SquadPlayerDirectoryEntry[] = (plRows ?? []).map(
      (r: {
        id: string;
        display_name: string | null;
        full_name: string | null;
        first_name: string | null;
        last_name: string | null;
        primary_position: string | null;
      }) => ({
        id: r.id,
        display_name:
          r.display_name ??
          r.full_name ??
          [r.first_name, r.last_name].filter(Boolean).join(" ") ??
          "Unknown",
        primary_position: r.primary_position,
      }),
    );

    return { dataset: { matches, participations, events }, players };
  });
