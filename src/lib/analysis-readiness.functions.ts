// Analysis Readiness data source — read-only.
//
// SELECT statements only. Readiness describes the tagging as it is stored; it
// never edits, backfills or re-tags an event.

import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission } from "@/lib/require-permission";
import { fetchAllRows } from "@/lib/supabase-paging";
import {
  computeReadiness,
  computeReadinessOverview,
  type ReadinessEvent,
  type ReadinessOverview,
  type ReadinessScore,
} from "@/lib/analysis-readiness";

const EVENT_COLUMNS =
  "id,match_id,event_type,outcome,side,player_id,related_player_id,period,x_start,y_start,video_start_ms,body_part,set_piece";

// Staff-only keys: players hold "stats.view", so it must NOT appear here —
// readiness reads match-wide event rows.
const VIEW_PERMISSIONS = [
  "match_analysis.view",
  "match_analysis.manage",
  "match_analysis.review",
];

type MatchRow = {
  id: string;
  kickoff_at: string | null;
  opponent_name: string | null;
  competition_name: string | null;
};

const labelOf = (m: MatchRow) =>
  `${m.opponent_name ?? "Opponent"}${m.competition_name ? ` · ${m.competition_name}` : ""}`;

/** Readiness for every match with tagged events, plus the team-wide score. */
export const getReadinessOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ReadinessOverview> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, VIEW_PERMISSIONS);

    const { data: mRows, error: mErr } = await supabase
      .from("matches")
      .select("id,kickoff_at,opponent_name,competition_name")
      .is("deleted_at", null)
      .order("kickoff_at", { ascending: false });
    if (mErr) throw new Error(mErr.message);
    const matches = (mRows ?? []) as MatchRow[];
    if (matches.length === 0)
      return { team: computeReadiness([]), matches: [] };

    const events = await fetchAllRows<ReadinessEvent>((from, to) =>
      supabase
        .from("match_events")
        .select(EVENT_COLUMNS)
        .in(
          "match_id",
          matches.map((m) => m.id),
        )
        .is("deleted_at", null)
        .order("id", { ascending: true })
        .range(from, to),
    );

    return computeReadinessOverview(
      matches.map((m) => ({ id: m.id, label: labelOf(m), kickoffAt: m.kickoff_at })),
      events,
    );
  });

/** Readiness for one match. */
export const getMatchReadiness = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { matchId: string }) => input)
  .handler(async ({ data, context }): Promise<ReadinessScore> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, VIEW_PERMISSIONS);

    const events = await fetchAllRows<ReadinessEvent>((from, to) =>
      supabase
        .from("match_events")
        .select(EVENT_COLUMNS)
        .eq("match_id", data.matchId)
        .is("deleted_at", null)
        .order("id", { ascending: true })
        .range(from, to),
    );
    return computeReadiness(events);
  });
