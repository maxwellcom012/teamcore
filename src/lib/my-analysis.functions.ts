// My Stats — player self-scoped analysis payload.
//
// Same database, same engine, same output shape as the staff Player Analysis
// page. The difference is the boundary: the squad-wide dataset is only ever
// materialised on the SERVER, purely so the radar can be benchmarked against
// the player's position cohort. What travels to the player's device is reduced
// to their own rows:
//   - matches they participated in (metadata only)
//   - their own participation rows
//   - events where they are the actor or the related actor
//   - the player directory entry for themselves plus teammate NAMES only
//     (needed so a pass label can read "→ 7 Ahmed", never their numbers)
//
// No teammate metric, event or minute ever leaves the server.

import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  createPlayerAnalysisEngine,
  templateForPosition,
  type AnalysisFilters,
  type PlayerAnalysisDataset,
  type RadarScore,
} from "@/lib/player-analysis";
import type { VideoSourceRow } from "@/lib/matches/video-sync";
import { requirePlayerMatchAccess } from "@/lib/player-match-access";
import { privateAnalysisDataset } from "@/lib/player-private-data";
import { fetchAllRows } from "@/lib/supabase-paging";

export interface MyAnalysisPayload {
  playerId: string;
  /** Position template the radar was scored against. */
  templateId: string;
  /** Own radar scores, benchmarked server-side against the position cohort. */
  scores: RadarScore[];
  /** Self-scoped dataset — safe to run the pure engine on in the browser. */
  dataset: PlayerAnalysisDataset;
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

/**
 * Everything the player's own Individual Analysis needs: their numbers, their
 * radar scores and their events.
 */
export const getMyAnalysis = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<MyAnalysisPayload> => {
    const { supabase, userId } = context;
    const playerId = await resolveMyPlayerId(supabase, userId);

    // Squad-wide read stays server-side: it exists only to build the cohort
    // benchmark for the radar (min–max across players of the same template).
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { buildPlayerAnalysisDataset } = await import("@/lib/player-analysis-dataset.server");
    const full = await buildPlayerAnalysisDataset(supabaseAdmin);

    const filters: AnalysisFilters = {};
    const engine = createPlayerAnalysisEngine(full, filters);
    const me = engine.analyse(playerId);
    const info = full.players.find((p) => p.id === playerId) ?? null;
    const position = me?.position ?? info?.primary_position ?? null;
    const template = templateForPosition(position);
    const scores = me ? (engine.radar([me], template).series[0]?.scores ?? []) : [];

    const visible = await fetchAllRows<{ id: string }>((from, to) =>
      supabase.from("matches").select("id").is("deleted_at", null).order("id").range(from, to),
    );
    const dataset = privateAnalysisDataset(full, playerId, new Set(visible.map((m) => m.id)));

    return { playerId, templateId: template.id, scores, dataset };
  });

/**
 * Video sources for a match the caller played in.
 *
 * `match_video_sources` has no player self-read policy (staff-only by design),
 * so participation is verified here with the caller's own RLS client before a
 * privileged read returns the source rows for that single match.
 */
export const listMyVideoSources = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { matchId: string } | undefined) => ({
    matchId: String(input?.matchId ?? ""),
  }))
  .handler(async ({ data, context }): Promise<VideoSourceRow[]> => {
    const { supabase, userId } = context;
    if (!data.matchId) throw new Error("matchId required");
    await requirePlayerMatchAccess(supabase, userId, data.matchId);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rows, error } = await supabaseAdmin
      .from("match_video_sources")
      .select(
        "id,match_id,period,kind,source_url,file_name,file_size,mime_type,duration_ms,clock_offset_ms,label",
      )
      .eq("match_id", data.matchId)
      .order("period", { ascending: true });
    if (error) throw new Error(error.message);
    return (rows ?? []) as unknown as VideoSourceRow[];
  });
