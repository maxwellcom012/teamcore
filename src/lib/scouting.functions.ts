// Phase 14I — Scouting: extended player directory.
//
// Fetches the metadata Scouting needs on top of the Player Statistics
// Engine dataset (nationality, preferred foot, date of birth, season,
// primary position). The statistics dataset itself is fetched via the
// existing getSquadStatisticsDataset — Scouting reuses the engine and
// never runs its own calculations.

import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission } from "@/lib/require-permission";

export interface ScoutingPlayerDirectoryEntry {
  id: string;
  display_name: string;
  primary_position: string | null;
  secondary_position: string | null;
  nationality: string | null;
  preferred_foot: string | null;
  date_of_birth: string | null; // ISO date
  jersey_number: number | null;
  status: string | null;
  photo_path: string | null;
  season_id: string | null;
  season_name: string | null;
}

export const getScoutingPlayerDirectory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ScoutingPlayerDirectoryEntry[]> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, [
      "players.view",
      "players.manage",
    ]);

    const { data, error } = await supabase
      .from("players")
      .select(
        "id,display_name,full_name,first_name,last_name,primary_position,secondary_position,nationality,preferred_foot,date_of_birth,jersey_number,status,photo_path,season_id,season:seasons(name)",
      )
      .is("deleted_at", null);
    if (error) throw new Error(error.message);

    return (data ?? []).map(
      (r: {
        id: string;
        display_name: string | null;
        full_name: string | null;
        first_name: string | null;
        last_name: string | null;
        primary_position: string | null;
        secondary_position: string | null;
        nationality: string | null;
        preferred_foot: string | null;
        date_of_birth: string | null;
        jersey_number: number | null;
        status: string | null;
        photo_path: string | null;
        season_id: string | null;
        season: { name: string | null } | null;
      }) => ({
        id: r.id,
        display_name:
          r.display_name ??
          r.full_name ??
          [r.first_name, r.last_name].filter(Boolean).join(" ") ??
          "Unknown",
        primary_position: r.primary_position,
        secondary_position: r.secondary_position,
        nationality: r.nationality,
        preferred_foot: r.preferred_foot,
        date_of_birth: r.date_of_birth,
        jersey_number: r.jersey_number,
        status: r.status,
        photo_path: r.photo_path,
        season_id: r.season_id,
        season_name: r.season?.name ?? null,
      }),
    );
  });
