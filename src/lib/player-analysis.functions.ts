// Player Analysis — data source.
//
// Squad-wide dataset for the Player Analysis page: match metadata (including
// the analyst's stored attacking direction), every participation row, every
// own-team event with its coordinates and period, and the player directory.
//
// Pure DB glue: all filtering, orientation and math live in the pure engine
// under src/lib/player-analysis/.

import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission } from "@/lib/require-permission";
import type {
  AnalysisEvent,
  AnalysisMatch,
  AnalysisParticipation,
  AnalysisPlayer,
  PlayerAnalysisDataset,
} from "@/lib/player-analysis";

function num(v: unknown): number | null {
  if (v == null) return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

export const getPlayerAnalysisDataset = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<PlayerAnalysisDataset> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, [
      "stats.view",
      "stats.manage",
      "players.view",
      "players.manage",
      "match_analysis.view",
      "match_analysis.manage",
      "match_analysis.review",
    ]);

    const { data: mRows, error: mErr } = await supabase
      .from("matches")
      .select(
        "id,kickoff_at,opponent_name,season_id,competition_type,competition_name,venue_type,attack_direction,duration_minutes",
      )
      .is("deleted_at", null)
      .order("kickoff_at", { ascending: true });
    if (mErr) throw new Error(mErr.message);
    const matches = (mRows ?? []) as unknown as AnalysisMatch[];

    const { data: plRows, error: plErr } = await supabase
      .from("players")
      .select("id,display_name,full_name,first_name,last_name,jersey_number,primary_position")
      .is("deleted_at", null);
    if (plErr) throw new Error(plErr.message);
    const players: AnalysisPlayer[] = (plRows ?? []).map(
      (r: {
        id: string;
        display_name: string | null;
        full_name: string | null;
        first_name: string | null;
        last_name: string | null;
        jersey_number: number | null;
        primary_position: string | null;
      }) => ({
        id: r.id,
        display_name:
          r.display_name ||
          r.full_name ||
          [r.first_name, r.last_name].filter(Boolean).join(" ") ||
          "Unknown player",
        jersey_number: r.jersey_number,
        primary_position: r.primary_position,
      }),
    );

    if (matches.length === 0) {
      return { matches: [], participations: [], events: [], players };
    }
    const matchIds = matches.map((m) => m.id);

    const { data: pRows, error: pErr } = await supabase
      .from("match_participations")
      .select("match_id,player_id,is_starter,minutes_played,position")
      .in("match_id", matchIds)
      .is("deleted_at", null);
    if (pErr) throw new Error(pErr.message);
    const participations = (pRows ?? []) as unknown as AnalysisParticipation[];

    // Some matches were tagged without ever filling the participation sheet
    // (events exist, participation rows do not). Fall back to the squad sheet
    // for those matches so the analysis still sees the players and minutes.
    const withParts = new Set(participations.map((p) => p.match_id));
    const missing = matchIds.filter((id) => !withParts.has(id));
    if (missing.length > 0) {
      const { data: sRows, error: sErr } = await supabase
        .from("match_squads")
        .select("match_id,player_id,role,minutes_played,position_code")
        .in("match_id", missing)
        .is("deleted_at", null);
      if (sErr) throw new Error(sErr.message);
      const durations = new Map<string, number>(
        (mRows ?? []).map((m: Record<string, unknown>) => [
          String(m["id"]),
          num(m["duration_minutes"]) ?? 90,
        ]),
      );
      for (const r of (sRows ?? []) as unknown as Array<{
        match_id: string;
        player_id: string;
        role: string;
        minutes_played: number | null;
        position_code: string | null;
      }>) {
        if (r.role === "not_in_squad" || r.role === "unused_sub") continue;
        const starter = r.role === "starter";
        const minutes =
          r.minutes_played && r.minutes_played > 0
            ? r.minutes_played
            : starter
              ? (durations.get(r.match_id) ?? 90)
              : 0;
        participations.push({
          match_id: r.match_id,
          player_id: r.player_id,
          is_starter: starter,
          minutes_played: minutes,
          position: r.position_code,
        });
      }
    }


    // The Data API caps a single response at 1000 rows, so page through the
    // event table explicitly — a truncated event set silently zeroes out
    // per-match metrics and heatmaps.
    const PAGE = 1000;
    const eRows: Record<string, unknown>[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabase
        .from("match_events")
        .select(
          "id,match_id,player_id,related_player_id,event_type,outcome,side,period,minute,second,x_start,y_start,x_end,y_end,body_part,set_piece,tags,video_source_id,video_start_ms,video_end_ms",
        )
        .in("match_id", matchIds)
        .is("deleted_at", null)
        .order("id", { ascending: true })
        .range(from, from + PAGE - 1);
      if (error) throw new Error(error.message);
      const page = (data ?? []) as unknown as Record<string, unknown>[];
      eRows.push(...page);
      if (page.length < PAGE) break;
    }


    const events: AnalysisEvent[] = (eRows ?? []).map((r: Record<string, unknown>) => ({
      id: String(r["id"]),
      match_id: String(r["match_id"]),
      player_id: (r["player_id"] as string | null) ?? null,
      related_player_id: (r["related_player_id"] as string | null) ?? null,
      event_type: String(r["event_type"]),
      outcome: String(r["outcome"]),
      side: String(r["side"]),
      period: String(r["period"]),
      minute: num(r["minute"]) ?? 0,
      second: num(r["second"]) ?? 0,
      body_part: (r["body_part"] as string | null) ?? null,
      set_piece: (r["set_piece"] as string | null) ?? null,
      tags: (r["tags"] as string[] | null) ?? null,
      x_start: num(r["x_start"]),
      y_start: num(r["y_start"]),
      x_end: num(r["x_end"]),
      y_end: num(r["y_end"]),
      video_source_id: (r["video_source_id"] as string | null) ?? null,
      video_start_ms: num(r["video_start_ms"]),
      video_end_ms: num(r["video_end_ms"]),
    }));

    return { matches, participations, events, players };
  });
