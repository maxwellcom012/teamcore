// Player Analysis — dataset builder (server only).
//
// ONE definition of "the analysis dataset", shared by:
//   - getPlayerAnalysisDataset (staff, permission-checked, RLS client)
//   - getMyAnalysis            (player self-view, privileged client, output
//                               reduced to the caller's own rows)
//
// Pure DB glue: no filtering, no math, no orientation — those all live in the
// pure engine under src/lib/player-analysis/.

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

// Durable, revision-checked cache for the whole dataset. The revision covers
// the roster scope plus every match id, so any event, participation, squad,
// match or player edit invalidates automatically — no TTL guessing.
const DATASET_CACHE_KEY = "player-analysis-dataset-v1";

/**
 * Squad-wide dataset served through the durable team-analysis cache.
 *
 * Always built with the privileged client so the cached payload can never be
 * truncated by a caller's RLS visibility; access control stays in the calling
 * server function (staff permission gate or player self-reduction), never here.
 */
export async function getCachedPlayerAnalysisDataset(): Promise<PlayerAnalysisDataset> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // Cheap id listing first: the cache revision is computed from exactly these
  // match ids, so a created or deleted match also changes the revision.
  const { data: idRows, error: idErr } = await supabaseAdmin
    .from("matches")
    .select("id")
    .is("deleted_at", null);
  if (idErr) throw new Error(idErr.message);
  const ids = (idRows ?? []).map((r: { id: string }) => r.id);
  const { cachedTeamAnalysis } = await import("@/lib/team-analysis-cache.server");
  return cachedTeamAnalysis(DATASET_CACHE_KEY, ids, () =>
    buildPlayerAnalysisDataset(supabaseAdmin),
  );
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export async function buildPlayerAnalysisDataset(
  client: any,
): Promise<PlayerAnalysisDataset> {
  // Matches and players are independent — fetch them in parallel.
  const [mRes, plRes] = await Promise.all([
    client
      .from("matches")
      .select(
        "id,kickoff_at,opponent_name,season_id,competition_type,competition_name,venue_type,attack_direction,duration_minutes",
      )
      .is("deleted_at", null)
      .order("kickoff_at", { ascending: true }),
    client
      .from("players")
      .select("id,display_name,full_name,first_name,last_name,jersey_number,primary_position,secondary_position")
      .is("deleted_at", null),
  ]);
  if (mRes.error) throw new Error(mRes.error.message);
  if (plRes.error) throw new Error(plRes.error.message);
  const mRows = mRes.data;
  const plRows = plRes.data;
  const matches = (mRows ?? []) as unknown as AnalysisMatch[];
  const players: AnalysisPlayer[] = (plRows ?? []).map(
    (r: {
      id: string;
      display_name: string | null;
      full_name: string | null;
      first_name: string | null;
      last_name: string | null;
      jersey_number: number | null;
      primary_position: string | null;
      secondary_position: string | null;
    }) => ({
      id: r.id,
      display_name:
        r.display_name ||
        r.full_name ||
        [r.first_name, r.last_name].filter(Boolean).join(" ") ||
        "Unknown player",
      jersey_number: r.jersey_number,
      primary_position: r.primary_position,
      secondary_position: r.secondary_position,
    }),
  );

  if (matches.length === 0) {
    return { matches: [], participations: [], events: [], players };
  }
  const matchIds = matches.map((m) => m.id);

  const { data: pRows, error: pErr } = await client
    .from("match_participations")
    .select("match_id,player_id,is_starter,minutes_played,position")
    .in("match_id", matchIds)
    .is("deleted_at", null);
  if (pErr) throw new Error(pErr.message);
  const participations = (pRows ?? []) as unknown as AnalysisParticipation[];

  // Some matches were tagged without ever filling the participation sheet
  // (events exist, participation rows do not). Fall back to the squad sheet for
  // those matches so the analysis still sees the players and minutes.
  const withParts = new Set(participations.map((p) => p.match_id));
  const missing = matchIds.filter((id) => !withParts.has(id));
  if (missing.length > 0) {
    const { data: sRows, error: sErr } = await client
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

  // The Data API caps a single response at 1000 rows, so page through the event
  // table explicitly — a truncated event set silently zeroes out per-match
  // metrics and heatmaps. Pages are fetched in PARALLEL: a count query first
  // tells us how many pages exist, turning ~15 sequential round-trips into one
  // wave. Ordering by id keeps the result deterministic across pages.
  const PAGE = 1000;
  const EVENT_COLS =
    "id,match_id,player_id,related_player_id,event_type,outcome,side,period,minute,second,x_start,y_start,x_end,y_end,body_part,set_piece,tags,video_source_id,video_start_ms,video_end_ms";
  const { count, error: cErr } = await client
    .from("match_events")
    .select("id", { count: "exact", head: true })
    .in("match_id", matchIds)
    .is("deleted_at", null);
  if (cErr) throw new Error(cErr.message);
  const pageCount = Math.ceil((count ?? 0) / PAGE);
  const pageResults = await Promise.all(
    Array.from({ length: pageCount }, (_, i) =>
      client
        .from("match_events")
        .select(EVENT_COLS)
        .in("match_id", matchIds)
        .is("deleted_at", null)
        .order("id", { ascending: true })
        .range(i * PAGE, i * PAGE + PAGE - 1),
    ),
  );
  const eRows: Record<string, unknown>[] = [];
  for (const res of pageResults) {
    if (res.error) throw new Error(res.error.message);
    eRows.push(...((res.data ?? []) as unknown as Record<string, unknown>[]));
  }

  const events: AnalysisEvent[] = eRows.map((r) => ({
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
}
/* eslint-enable @typescript-eslint/no-explicit-any */
