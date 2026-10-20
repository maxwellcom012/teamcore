// Team-level sequence dataset — read-only.
//
// The Sequence Workspace reconstructs one match at a time; the Team Profile
// needs the same engine across the whole squad dataset. This function returns
// exactly the persisted columns the engine reads, nothing else. SELECT only:
// no event is edited, migrated or re-tagged here.

import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission } from "@/lib/require-permission";
import { fetchRowsByMatch } from "@/lib/supabase-paging";

export interface TeamSequenceMatchRow {
  id: string;
  opponent_name: string | null;
  competition_name: string | null;
  /** Reusable competition kind (league / cup / friendly / …) for team filters. */
  competition_type: string | null;
  season_id: string | null;
  status: string | null;
  venue_type: string | null;
  kickoff_at: string | null;
  attack_direction: Record<string, "left" | "right"> | null;
}

export interface TeamSequenceEventRow {
  id: string;
  match_id: string;
  period: string | null;
  minute: number | null;
  second: number | null;
  event_type: string | null;
  outcome: string | null;
  player_id: string | null;
  /** Receiver of a pass — the continuity signal the chain needs. */
  related_player_id: string | null;
  possession_id: string | null;
  sequence_index: number | null;
  side: string | null;
  x_start: number | null;
  y_start: number | null;
  x_end: number | null;
  y_end: number | null;
  video_start_ms: number | null;
  video_end_ms: number | null;
  video_source_id: string | null;
}

export interface TeamSequenceDataset {
  matches: TeamSequenceMatchRow[];
  /** Raw persisted event rows, cast to OverlayEvent by the caller. */
  events: TeamSequenceEventRow[];
}

export const getTeamSequenceDataset = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<TeamSequenceDataset> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, [
      "match_analysis.view",
      "match_analysis.manage",
      "match_analysis.tag",
      "match_analysis.review",
    ]);

    const { data: mRows, error: mErr } = await supabase
      .from("matches")
      .select(
        "id,opponent_name,competition_name,competition_type,season_id,status,kickoff_at,attack_direction,venue_type",
      )
      .is("deleted_at", null)
      .order("kickoff_at", { ascending: false });
    if (mErr) throw new Error(mErr.message);
    const matches = (mRows ?? []) as TeamSequenceMatchRow[];
    if (matches.length === 0) return { matches: [], events: [] };

    // Paged read: the Data API caps one response at 1,000 rows, and a partial
    // event set silently drops whole matches from the sequence engine.
    const matchIds = matches.map((m) => m.id);
    const events = await fetchRowsByMatch<TeamSequenceEventRow>(matchIds, (matchId, after, limit) => {
      let q = supabase
        .from("match_events")
        .select(
          "id,match_id,period,minute,second,event_type,outcome,player_id,related_player_id,possession_id,sequence_index,side,x_start,y_start,x_end,y_end,video_start_ms,video_end_ms,video_source_id",
        )
        .eq("match_id", matchId)
        .is("deleted_at", null);
      if (after) q = q.gt("id", after);
      return q.order("id", { ascending: true }).limit(limit);
    });

    return { matches, events };
  });
