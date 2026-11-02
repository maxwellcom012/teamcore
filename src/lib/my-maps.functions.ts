// My Match Maps — player-scoped data source for the "My Stats → My match maps"
// view.
//
// Players hold no staff permissions, so RLS gives them access only to their
// OWN match rows (player self-read policies on matches / match_participations
// / match_events). This module verifies the caller is a player who actually
// participated in the requested match, then returns exactly that player's
// events plus a squad name directory (names only) so map labels stay readable.
// No other player's event data ever leaves the server.

import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { fetchAllRows } from "@/lib/supabase-paging";
import { requirePlayerMatchAccess } from "@/lib/player-match-access";

export interface MyMapMatchListItem {
  id: string;
  opponent_name: string;
  kickoff_at: string;
  competition_name: string | null;
  competition_type: string;
  venue_type: string;
  score_own: number | null;
  score_opponent: number | null;
  minutes_played: number;
  is_starter: boolean;
}

export interface MyMapRosterEntry {
  id: string;
  full_name: string;
  jersey_number: number | null;
  primary_position: string | null;
  photo_path: string | null;
}

export interface MyMatchMapInfo {
  id: string;
  opponent_name: string;
  kickoff_at: string;
  competition_name: string | null;
  venue_type: string;
  score_own: number | null;
  score_opponent: number | null;
  status: string;
  /** Per-period attacking direction, presentation-only. */
  attack_direction: Record<string, "left" | "right"> | null;
}


export interface MyMatchMapEvent {
  id: string;
  event_type: string;
  outcome: string;
  minute: number;
  second: number;
  period?: string;
  side?: string | null;
  player_id: string | null;
  related_player_id: string | null;
  possession_id: string | null;
  x_start?: number | null;
  y_start?: number | null;
  x_end?: number | null;
  y_end?: number | null;
  tags?: string[] | null;
}

export interface MyMatchMapData {
  match: MyMatchMapInfo;
  events: MyMatchMapEvent[];
  roster: MyMapRosterEntry[];
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function resolveMyPlayerId(supabase: any, userId: string): Promise<string> {
  const { data, error } = await supabase
    .from("players")
    .select("id")
    .eq("profile_id", userId)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("No player profile is linked to your account.");
  return data.id as string;
}

/** Matches the signed-in player appeared in, newest first. */
export const listMyMapMatches = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<MyMapMatchListItem[]> => {
    const { supabase, userId } = context;
    const playerId = await resolveMyPlayerId(supabase, userId);

    // RLS: players can only read their own participation rows and matches they
    // participated in, so this query is self-scoping.
    const { data, error } = await supabase
      .from("match_participations")
      .select(
        "minutes_played,is_starter,match:matches!inner(id,opponent_name,kickoff_at,competition_name,competition_type,venue_type,score_own,score_opponent,deleted_at)",
      )
      .eq("player_id", playerId)
      .is("deleted_at", null)
      .is("match.deleted_at", null);
    if (error) throw new Error(error.message);

    const rows = (data ?? []) as unknown as Array<{
      minutes_played: number;
      is_starter: boolean;
      match: {
        id: string;
        opponent_name: string;
        kickoff_at: string;
        competition_name: string | null;
        competition_type: string;
        venue_type: string;
        score_own: number | null;
        score_opponent: number | null;
      };
    }>;

    return rows
      .map((r) => ({
        id: r.match.id,
        opponent_name: r.match.opponent_name,
        kickoff_at: r.match.kickoff_at,
        competition_name: r.match.competition_name,
        competition_type: r.match.competition_type,
        venue_type: r.match.venue_type,
        score_own: r.match.score_own,
        score_opponent: r.match.score_opponent,
        minutes_played: r.minutes_played,
        is_starter: r.is_starter,
      }))
      .sort((a, b) => (a.kickoff_at < b.kickoff_at ? 1 : -1));
  });

/**
 * Everything the map engine needs for ONE match the signed-in player played
 * in: the caller's own events (RLS + explicit filter) and a names-only squad
 * directory for labels.
 */
export const getMyMatchMapData = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { matchId: string } | undefined) => ({
    matchId: String(input?.matchId ?? ""),
  }))
  .handler(async ({ data, context }): Promise<MyMatchMapData> => {
    const { supabase, userId } = context;
    if (!data.matchId) throw new Error("matchId required");
    const playerId = await resolveMyPlayerId(supabase, userId);

    await requirePlayerMatchAccess(supabase, userId, data.matchId);

    // Match info + the caller's own events. The explicit OR filter mirrors the
    // RLS policy (defense in depth): primary actor OR related actor only.
    const [matchRes, eventsRes] = await Promise.all([
      supabase
        .from("matches")
        .select(
          "id,opponent_name,kickoff_at,competition_name,venue_type,score_own,score_opponent,status,attack_direction",
        )

        .eq("id", data.matchId)
        .is("deleted_at", null)
        .maybeSingle(),
      supabase.rpc("my_private_match_events", { _match_id: data.matchId }),
    ]);
    if (matchRes.error) throw new Error(matchRes.error.message);
    if (!matchRes.data) throw new Error("Match not found.");

    if (eventsRes.error) throw new Error(eventsRes.error.message);
    const roster: MyMapRosterEntry[] = [];
    // The caller must always be present even if their participation row was
    // recorded differently.
    {
      const { data: me } = await supabase
        .from("players")
        .select("id,full_name,jersey_number,primary_position,photo_path")
        .eq("id", playerId)
        .maybeSingle();
      if (me) roster.push(me as MyMapRosterEntry);
    }

    return {
      match: matchRes.data as unknown as MyMatchMapInfo,
      events: (eventsRes.data ?? []) as unknown as MyMatchMapEvent[],
      roster,
    };
  });
