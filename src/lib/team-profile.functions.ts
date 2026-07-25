// Phase 14F — Team Profile data source.
//
// Server function returning the squad-roster dataset the Team Profile view
// needs on top of the Team Statistics Engine: player identity attributes
// (position, dob, height, weight, preferred foot, jersey) and per-match
// participation rows across the whole squad (with position + captain flag).
//
// This is roster metadata only. Statistics are computed by the existing
// Team Statistics Engine — this file adds no calculators.

import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission } from "@/lib/require-permission";

export interface TeamProfilePlayerRow {
  id: string;
  first_name: string | null;
  last_name: string | null;
  full_name: string | null;
  display_name: string | null;
  jersey_number: number | null;
  primary_position: string | null;
  date_of_birth: string | null;
  height_cm: number | null;
  weight_kg: number | null;
  preferred_foot: "left" | "right" | "both" | null;
  status: string | null;
  photo_path: string | null;
}

export interface TeamProfileParticipationRow {
  match_id: string;
  player_id: string;
  is_starter: boolean;
  is_captain: boolean;
  minutes_played: number;
  position: string | null;
}

export interface TeamProfileMatchRow {
  id: string;
  kickoff_at: string;
  season_id: string | null;
  competition_type: string;
  venue_type: string;
  duration_minutes: number | null;
  abandoned: boolean | null;
}

export interface TeamProfileDataset {
  players: TeamProfilePlayerRow[];
  participations: TeamProfileParticipationRow[];
  matches: TeamProfileMatchRow[];
}

export const getTeamProfileDataset = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<TeamProfileDataset> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["players.view", "players.manage"]);

    const [playersRes, matchesRes] = await Promise.all([
      supabase
        .from("players")
        .select(
          "id,first_name,last_name,full_name,display_name,jersey_number,primary_position,date_of_birth,height_cm,weight_kg,preferred_foot,status,photo_path",
        )
        .is("deleted_at", null),
      supabase
        .from("matches")
        .select("id,kickoff_at,season_id,competition_type,venue_type,duration_minutes,abandoned")
        .is("deleted_at", null),
    ]);

    if (playersRes.error) throw new Error(playersRes.error.message);
    if (matchesRes.error) throw new Error(matchesRes.error.message);

    const players = (playersRes.data ?? []) as TeamProfilePlayerRow[];
    const matches = (matchesRes.data ?? []) as TeamProfileMatchRow[];

    if (matches.length === 0) {
      return { players, participations: [], matches };
    }
    const matchIds = matches.map((m) => m.id);

    const { data: pRows, error: pErr } = await supabase
      .from("match_participations")
      .select("match_id,player_id,is_starter,is_captain,minutes_played,position")
      .in("match_id", matchIds)
      .is("deleted_at", null);
    if (pErr) throw new Error(pErr.message);

    const participations = (pRows ?? []) as TeamProfileParticipationRow[];

    return { players, participations, matches };
  });
