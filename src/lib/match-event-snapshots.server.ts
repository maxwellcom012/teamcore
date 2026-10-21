// Per-match event snapshots (server only).
//
// Each match's live (non-deleted) events are stored once as a single row.
// A database trigger drops the row whenever any event of that match changes,
// so a snapshot is never stale. Reads cost one row per match instead of
// thousands of event rows, which keeps the database load flat when many
// people open the analysis pages at the same time.
//
// Callers MUST check the caller's permissions before using this module: it
// reads with the privileged client.

import { fetchRowsByMatch } from "@/lib/supabase-paging";

/** Bump when SNAPSHOT_COLUMNS changes so old snapshots are rebuilt. */
export const SNAPSHOT_SCHEMA_VERSION = 2;

const SNAPSHOT_COLUMNS =
  "id,match_id,period,minute,second,player_id,related_player_id,parent_event_id,possession_id,sequence_index,event_type,outcome,side,tags,x_start,y_start,x_end,y_end,body_part,set_piece,metadata,video_source_id,video_start_ms,video_end_ms";

export type SnapshotEvent = Record<string, unknown> & { id: string; match_id: string };

const READ_CHUNK = 10;

/** Events for the given matches, ordered by match then id. Projects to `columns`. */
export async function getMatchEventsFromSnapshots<T>(
  matchIds: string[],
  columns: readonly string[],
): Promise<T[]> {
  if (matchIds.length === 0) return [];
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = supabaseAdmin as any;

  const byMatch = new Map<string, SnapshotEvent[]>();
  for (let i = 0; i < matchIds.length; i += READ_CHUNK) {
    const ids = matchIds.slice(i, i + READ_CHUNK);
    const { data, error } = await db
      .from("match_event_snapshots")
      .select("match_id,schema_version,events")
      .in("match_id", ids)
      .eq("schema_version", SNAPSHOT_SCHEMA_VERSION);
    if (error) throw new Error(error.message);
    for (const r of data ?? []) byMatch.set(r.match_id, r.events as SnapshotEvent[]);
  }

  const missing = matchIds.filter((id) => !byMatch.has(id));
  if (missing.length > 0) {
    const startedAt = new Date(Date.now() - 2000).toISOString();
    const rows = await fetchRowsByMatch<SnapshotEvent>(missing, (matchId, after, limit) => {
      let q = db
        .from("match_events")
        .select(SNAPSHOT_COLUMNS)
        .eq("match_id", matchId)
        .is("deleted_at", null);
      if (after) q = q.gt("id", after);
      return q.order("id", { ascending: true }).limit(limit);
    });
    for (const id of missing) byMatch.set(id, []);
    for (const r of rows) byMatch.get(r.match_id)?.push(r);
    const upserts = missing.map((id) => ({
      match_id: id,
      schema_version: SNAPSHOT_SCHEMA_VERSION,
      event_count: byMatch.get(id)?.length ?? 0,
      events: byMatch.get(id) ?? [],
      built_at: new Date().toISOString(),
    }));
    // Best effort: a failed write only means the next read rebuilds again.
    for (let i = 0; i < upserts.length; i += READ_CHUNK) {
      const { error } = await db
        .from("match_event_snapshots")
        .upsert(upserts.slice(i, i + READ_CHUNK), { onConflict: "match_id" });
      if (error) console.error("[snapshots] write failed", error.message);
    }
    // An edit that landed while we were reading would leave a stale snapshot
    // behind (its trigger fired before our write). Drop those; next read rebuilds.
    const { data: changed } = await db
      .from("match_events")
      .select("match_id")
      .in("match_id", missing)
      .gte("updated_at", startedAt)
      .limit(1000);
    const stale = [...new Set((changed ?? []).map((r: { match_id: string }) => r.match_id))];
    if (stale.length > 0) {
      await db.from("match_event_snapshots").delete().in("match_id", stale);
    }
  }

  const out: T[] = [];
  for (const id of matchIds) {
    for (const e of byMatch.get(id) ?? []) out.push(project(e, columns) as T);
  }
  return out;
}

function project(e: SnapshotEvent, columns: readonly string[]) {
  const o: Record<string, unknown> = {};
  for (const c of columns) o[c] = e[c] ?? null;
  return o;
}
