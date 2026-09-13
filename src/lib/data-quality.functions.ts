// Data Quality Audit data source — read-only.
//
// Returns the persisted match-analysis dataset the audit engine describes.
// SELECT statements only: this phase never edits, migrates or re-tags data.

import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission } from "@/lib/require-permission";
import { fetchAllRows } from "@/lib/supabase-paging";
import type {
  DataQualityDataset,
  QualityEventRow,
  QualityMatchRow,
} from "@/lib/data-quality";

export const getDataQualityDataset = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<DataQualityDataset> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, [
      "match_analysis.view",
      "match_analysis.manage",
      "match_analysis.review",
    ]);

    const { data: mRows, error: mErr } = await supabase
      .from("matches")
      .select("id,kickoff_at,opponent_name,competition_name,status")
      .is("deleted_at", null)
      .order("kickoff_at", { ascending: false });
    if (mErr) throw new Error(mErr.message);
    const matches = (mRows ?? []) as QualityMatchRow[];
    if (matches.length === 0) return { matches: [], events: [] };

    // Paged read: one Data API response is capped at 1,000 rows, and an audit
    // computed on a partial history would hide the very gaps it looks for.
    const matchIds = matches.map((m) => m.id);
    const events = await fetchAllRows<QualityEventRow>((from, to) =>
      supabase
        .from("match_events")
        .select(
          "id,match_id,event_type,outcome,side,player_id,period,minute,second,x_start,y_start,x_end,y_end,video_start_ms",
        )
        .in("match_id", matchIds)
        .is("deleted_at", null)
        .order("id", { ascending: true })
        .range(from, to),
    );

    return { matches, events };
  });
